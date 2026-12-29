import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const { user, error } = await requireAuth();
  if (error) return error;

  const [profile, skills, experiences, educations] = await Promise.all([
    prisma.userProfile.findUnique({ where: { userId: user.id } }),
    prisma.skill.findMany({ where: { userId: user.id }, orderBy: { name: "asc" } }),
    prisma.experience.findMany({ where: { userId: user.id } }),
    prisma.education.findMany({ where: { userId: user.id } }),
  ]);

  return NextResponse.json({ profile, skills, experiences, educations });
}

export async function PATCH(req: NextRequest) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const body = (await req.json()) as {
    fullName?: string;
    email?: string;
    phone?: string;
    location?: string;
    linkedinUrl?: string;
    githubUrl?: string;
    portfolioUrl?: string;
    totalExperienceYears?: number;
    currentCompany?: string;
    currentTitle?: string;
    summary?: string;
    skills?: string[];
    certifications?: string[];
    projects?: string[];
  };

  const profile = await prisma.userProfile.upsert({
    where: { userId: user.id },
    update: {
      fullName: body.fullName,
      email: body.email,
      phone: body.phone,
      location: body.location,
      linkedinUrl: body.linkedinUrl,
      githubUrl: body.githubUrl,
      portfolioUrl: body.portfolioUrl,
      totalExperienceYears:
        typeof body.totalExperienceYears === "number" ? body.totalExperienceYears : undefined,
      currentCompany: body.currentCompany,
      currentTitle: body.currentTitle,
      summary: body.summary,
      certificationsJson: body.certifications
        ? JSON.stringify(body.certifications)
        : undefined,
      projectsJson: body.projects ? JSON.stringify(body.projects) : undefined,
    },
    create: {
      userId: user.id,
      fullName: body.fullName || user.name,
      email: body.email || user.email,
      phone: body.phone,
      location: body.location,
      linkedinUrl: body.linkedinUrl,
      githubUrl: body.githubUrl,
      portfolioUrl: body.portfolioUrl,
      totalExperienceYears: body.totalExperienceYears ?? 0,
      currentCompany: body.currentCompany,
      currentTitle: body.currentTitle,
      summary: body.summary,
      certificationsJson: JSON.stringify(body.certifications || []),
      projectsJson: JSON.stringify(body.projects || []),
    },
  });

  if (Array.isArray(body.skills)) {
    const normalized = Array.from(
      new Set(body.skills.map((s) => s.trim()).filter(Boolean))
    );
    await prisma.skill.deleteMany({ where: { userId: user.id } });
    if (normalized.length > 0) {
      await prisma.skill.createMany({
        data: normalized.map((name) => ({
          userId: user.id,
          name,
          source: "manual",
        })),
      });
    }
  }

  const skills = await prisma.skill.findMany({
    where: { userId: user.id },
    orderBy: { name: "asc" },
  });

  return NextResponse.json({ profile, skills });
}
