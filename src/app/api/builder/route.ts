import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { customizeResumeWithAI, generateCoverLetterWithAI } from "@/lib/ollama";
import { saveUserFile } from "@/lib/storage";
import { safeJsonParse } from "@/lib/utils";

export async function POST(req: NextRequest) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const body = (await req.json()) as {
    jobId?: string;
    customJobTitle?: string;
    customCompany?: string;
    customJobDescription?: string;
  };

  const [primaryResume, profile, skills, modelSetting] = await Promise.all([
    prisma.resume.findFirst({
      where: { userId: user.id },
      orderBy: [{ isPrimary: "desc" }, { createdAt: "desc" }],
    }),
    prisma.userProfile.findUnique({ where: { userId: user.id } }),
    prisma.skill.findMany({ where: { userId: user.id } }),
    prisma.systemSetting.findUnique({ where: { key: "ai_selected_model" } }),
  ]);

  if (!primaryResume) {
    return NextResponse.json(
      { error: "Upload a resume first to use the AI Resume & Cover Letter Builder." },
      { status: 400 }
    );
  }

  let jobTitle = body.customJobTitle || "Software Engineer";
  let company = body.customCompany || "Target Company";
  let jobDescription = body.customJobDescription || "";
  let matchingSkills = skills.map((s) => s.name).slice(0, 8);

  if (body.jobId) {
    const job = await prisma.job.findUnique({ where: { id: body.jobId } });
    if (job) {
      jobTitle = job.title;
      company = job.company;
      jobDescription = job.description;
      const match = await prisma.jobMatch.findUnique({
        where: { userId_jobId: { userId: user.id, jobId: job.id } },
      });
      if (match) {
        matchingSkills = safeJsonParse<string[]>(match.matchingSkillsJson, matchingSkills);
      }
    }
  }

  const preferredModel = modelSetting ? JSON.parse(modelSetting.valueJson) : undefined;
  const candidateName = profile?.fullName || user.name || "Candidate";
  const candidateSkills = skills.map((s) => s.name);

  const [tailoredResume, coverLetter] = await Promise.all([
    customizeResumeWithAI({
      rawResumeText: primaryResume.parsedText || "",
      candidateName,
      skills: candidateSkills,
      matchingSkills,
      jobTitle,
      company,
      jobDescription,
      preferredModel,
    }),
    generateCoverLetterWithAI({
      candidateName,
      candidateSkills,
      experienceYears: profile?.totalExperienceYears || 0,
      currentTitle: profile?.currentTitle,
      resumeSummary: profile?.summary,
      jobTitle,
      company,
      jobDescription,
      matchingSkills,
      preferredModel,
    }),
  ]);

  const [resumePath, coverPath] = await Promise.all([
    saveUserFile(user.id, "documents", `builder-resume-${company}.md`, tailoredResume.content),
    saveUserFile(user.id, "documents", `builder-cover-${company}.md`, coverLetter.content),
  ]);

  return NextResponse.json({
    tailoredResume: { ...tailoredResume, filePath: resumePath },
    coverLetter: { ...coverLetter, filePath: coverPath },
  });
}
