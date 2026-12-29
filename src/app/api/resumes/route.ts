import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { saveUserFile, validateResumeFile } from "@/lib/storage";
import { extractTextFromBuffer } from "@/lib/resume-parser";
import { analyzeResumeWithAI } from "@/lib/ollama";

export async function GET() {
  const { user, error } = await requireAuth();
  if (error) return error;

  const resumes = await prisma.resume.findMany({
    where: { userId: user.id },
    orderBy: [{ isPrimary: "desc" }, { createdAt: "desc" }],
    include: {
      analyses: { orderBy: { createdAt: "desc" }, take: 1 },
      versions: { orderBy: { versionNumber: "desc" } },
    },
  });

  return NextResponse.json({ resumes });
}

export async function POST(req: NextRequest) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const rl = checkRateLimit(`upload:${user.id}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many uploads. Please wait a minute." },
      { status: 429 }
    );
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const customTitle = formData.get("title");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No resume file provided" }, { status: 400 });
    }

    const validated = await validateResumeFile(file);
    const savedPath = await saveUserFile(
      user.id,
      "resumes",
      validated.safeOriginalName,
      validated.buffer
    );

    const parsedText = await extractTextFromBuffer(validated.buffer, validated.extension);
    if (!parsedText || parsedText.length < 20) {
      return NextResponse.json(
        {
          error:
            "Could not extract readable text from this file. If it is a scanned image PDF, please upload a text-based PDF or DOCX.",
        },
        { status: 422 }
      );
    }

    const aiModelSetting = await prisma.systemSetting.findUnique({
      where: { key: "ai_selected_model" },
    });
    const preferredModel = aiModelSetting ? JSON.parse(aiModelSetting.valueJson) : undefined;
    const analysis = await analyzeResumeWithAI(parsedText, preferredModel);

    // Mark previous resumes non-primary if this is the first or set as primary
    await prisma.resume.updateMany({
      where: { userId: user.id },
      data: { isPrimary: false },
    });

    const title =
      typeof customTitle === "string" && customTitle.trim().length > 0
        ? customTitle.trim().slice(0, 100)
        : validated.safeOriginalName;

    const resume = await prisma.resume.create({
      data: {
        userId: user.id,
        title,
        originalFileName: validated.safeOriginalName,
        filePath: savedPath,
        fileType: validated.extension,
        fileSize: validated.buffer.length,
        isPrimary: true,
        parsedText,
        parsedDataJson: JSON.stringify(analysis.extracted),
        versions: {
          create: {
            userId: user.id,
            versionNumber: 1,
            label: "Original Upload",
            parsedDataJson: JSON.stringify(analysis.extracted),
            filePath: savedPath,
          },
        },
        analyses: {
          create: {
            userId: user.id,
            modelUsed: analysis.modelUsed,
            analysisMode: analysis.mode,
            summary: analysis.summary,
            strengthsJson: JSON.stringify(analysis.strengths),
            gapsJson: JSON.stringify(analysis.gaps),
            extractedJson: JSON.stringify(analysis.extracted),
          },
        },
      },
      include: {
        analyses: true,
        versions: true,
      },
    });

    // Sync extracted personal & professional info into UserProfile (without overwriting existing non-empty fields unless blank)
    const ex = analysis.extracted;
    await prisma.userProfile.upsert({
      where: { userId: user.id },
      update: {
        fullName: ex.fullName ?? undefined,
        email: ex.email ?? undefined,
        phone: ex.phone ?? undefined,
        location: ex.location ?? undefined,
        linkedinUrl: ex.linkedinUrl ?? undefined,
        githubUrl: ex.githubUrl ?? undefined,
        portfolioUrl: ex.portfolioUrl ?? undefined,
        totalExperienceYears: ex.totalExperienceYears || 0,
        currentCompany: ex.currentCompany ?? undefined,
        currentTitle: ex.currentTitle ?? undefined,
        summary: analysis.summary || ex.summary || undefined,
        certificationsJson: JSON.stringify(ex.certifications),
        projectsJson: JSON.stringify(ex.projects),
      },
      create: {
        userId: user.id,
        fullName: ex.fullName || user.name,
        email: ex.email || user.email,
        phone: ex.phone,
        location: ex.location,
        linkedinUrl: ex.linkedinUrl,
        githubUrl: ex.githubUrl,
        portfolioUrl: ex.portfolioUrl,
        totalExperienceYears: ex.totalExperienceYears || 0,
        currentCompany: ex.currentCompany,
        currentTitle: ex.currentTitle,
        summary: analysis.summary || ex.summary,
        certificationsJson: JSON.stringify(ex.certifications),
        projectsJson: JSON.stringify(ex.projects),
      },
    });

    // Sync extracted skills
    for (const skillName of ex.skills) {
      await prisma.skill.upsert({
        where: { userId_name: { userId: user.id, name: skillName } },
        update: { resumeId: resume.id },
        create: {
          userId: user.id,
          resumeId: resume.id,
          name: skillName,
          source: "extracted",
        },
      });
    }

    // Replace extracted experiences & educations for this resume
    if (ex.experiences.length > 0) {
      await prisma.experience.deleteMany({ where: { userId: user.id, resumeId: resume.id } });
      await prisma.experience.createMany({
        data: ex.experiences.map((e) => ({
          userId: user.id,
          resumeId: resume.id,
          company: e.company,
          title: e.title,
          location: e.location || null,
          startDate: e.startDate || null,
          endDate: e.endDate || null,
          isCurrent: e.isCurrent,
          description: e.description || null,
          highlightsJson: JSON.stringify(e.highlights || []),
        })),
      });
    }

    if (ex.educations.length > 0) {
      await prisma.education.deleteMany({ where: { userId: user.id, resumeId: resume.id } });
      await prisma.education.createMany({
        data: ex.educations.map((ed) => ({
          userId: user.id,
          resumeId: resume.id,
          institution: ed.institution,
          degree: ed.degree || null,
          fieldOfStudy: ed.fieldOfStudy || null,
          startDate: ed.startDate || null,
          endDate: ed.endDate || null,
          grade: ed.grade || null,
        })),
      });
    }

    await prisma.systemLog.create({
      data: {
        level: "info",
        category: "resume",
        message: `Uploaded & parsed resume "${title}" (${analysis.mode})`,
        userId: user.id,
      },
    });

    return NextResponse.json({ resume, analysis }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to process resume";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
