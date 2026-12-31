import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { analyzeResumeWithAI } from "@/lib/ollama";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const { id } = await context.params;
  const resume = await prisma.resume.findFirst({
    where: { id, userId: user.id },
  });

  if (!resume || !resume.parsedText) {
    return NextResponse.json({ error: "Resume text not found" }, { status: 404 });
  }

  const aiModelSetting = await prisma.systemSetting.findUnique({
    where: { key: "ai_selected_model" },
  });
  const preferredModel = aiModelSetting ? JSON.parse(aiModelSetting.valueJson) : undefined;
  const analysis = await analyzeResumeWithAI(resume.parsedText, preferredModel);
  const ex = analysis.extracted;

  await prisma.resume.update({
    where: { id: resume.id },
    data: { parsedDataJson: JSON.stringify(ex) },
  });

  await prisma.resumeAnalysis.create({
    data: {
      resumeId: resume.id,
      userId: user.id,
      modelUsed: analysis.modelUsed,
      analysisMode: analysis.mode,
      summary: analysis.summary,
      strengthsJson: JSON.stringify(analysis.strengths),
      gapsJson: JSON.stringify(analysis.gaps),
      extractedJson: JSON.stringify(ex),
    },
  });

  await prisma.userProfile.upsert({
    where: { userId: user.id },
    update: {
      fullName: ex.fullName ?? undefined,
      email: ex.email ?? undefined,
      phone: ex.phone ?? undefined,
      location: ex.location ?? null,
      linkedinUrl: ex.linkedinUrl ?? null,
      githubUrl: ex.githubUrl ?? null,
      portfolioUrl: ex.portfolioUrl ?? null,
      totalExperienceYears: ex.totalExperienceYears || 0,
      currentCompany: ex.currentCompany ?? null,
      currentTitle: ex.currentTitle ?? null,
      summary: ex.summary || analysis.summary || undefined,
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
      summary: ex.summary || analysis.summary,
      certificationsJson: JSON.stringify(ex.certifications),
      projectsJson: JSON.stringify(ex.projects),
    },
  });

  return NextResponse.json({ analysis });
}
