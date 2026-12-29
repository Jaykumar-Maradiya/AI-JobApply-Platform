import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import {
  customizeResumeWithAI,
  generateApplicationAnswersWithAI,
  generateCoverLetterWithAI,
} from "@/lib/ollama";
import { saveUserFile } from "@/lib/storage";
import { safeJsonParse } from "@/lib/utils";

export async function GET(req: NextRequest) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() || "";
  const status = searchParams.get("status") || "";
  const archived = searchParams.get("archived") === "true";
  const format = searchParams.get("format") || "json";
  const sortBy = searchParams.get("sortBy") || "updatedAt";
  const sortDir = searchParams.get("sortDir") === "asc" ? "asc" : "desc";
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
  const pageSize = Math.min(100, Math.max(1, parseInt(searchParams.get("pageSize") || "20", 10)));

  const where = {
    userId: user.id,
    isArchived: archived,
    ...(status ? { status } : {}),
    ...(q
      ? {
          job: {
            OR: [
              { title: { contains: q } },
              { company: { contains: q } },
              { location: { contains: q } },
            ],
          },
        }
      : {}),
  };

  const applications = await prisma.application.findMany({
    where,
    orderBy:
      sortBy === "appliedAt"
        ? { appliedAt: sortDir }
        : sortBy === "status"
          ? { status: sortDir }
          : { updatedAt: sortDir },
    skip: format === "csv" ? 0 : (page - 1) * pageSize,
    take: format === "csv" ? 500 : pageSize,
    include: {
      job: { include: { source: { select: { name: true, key: true } } } },
      match: { select: { totalScore: true, category: true } },
      documents: { select: { id: true, docType: true, title: true } },
    },
  });

  if (format === "csv") {
    const header = [
      "Company",
      "Job Title",
      "Match %",
      "Location",
      "Salary",
      "Source",
      "Status",
      "Application Date",
      "URL",
    ].join(",");
    const rows = applications.map((a) =>
      [
        `"${(a.job.company || "").replace(/"/g, '""')}"`,
        `"${(a.job.title || "").replace(/"/g, '""')}"`,
        a.match?.totalScore ?? "",
        `"${(a.job.location || "").replace(/"/g, '""')}"`,
        `"${(a.job.salaryText || "").replace(/"/g, '""')}"`,
        `"${(a.job.source.name || "").replace(/"/g, '""')}"`,
        `"${a.status}"`,
        a.appliedAt ? a.appliedAt.toISOString() : "",
        `"${a.job.applyUrl}"`,
      ].join(",")
    );
    return new NextResponse([header, ...rows].join("\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="applications-export.csv"',
      },
    });
  }

  const total = await prisma.application.count({ where });
  return NextResponse.json({ applications, total, page, pageSize });
}

export async function POST(req: NextRequest) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const body = (await req.json()) as { jobId?: string };
  if (!body.jobId) {
    return NextResponse.json({ error: "jobId is required" }, { status: 400 });
  }

  const idempotencyKey = crypto
    .createHash("sha256")
    .update(`${user.id}:${body.jobId}`)
    .digest("hex");

  const existing = await prisma.application.findUnique({
    where: { idempotencyKey },
    include: { documents: true, answers: true },
  });
  if (existing) {
    return NextResponse.json({ application: existing, duplicate: true });
  }

  const [job, match, primaryResume, profile, skills] = await Promise.all([
    prisma.job.findUnique({ where: { id: body.jobId }, include: { source: true } }),
    prisma.jobMatch.findUnique({
      where: { userId_jobId: { userId: user.id, jobId: body.jobId } },
    }),
    prisma.resume.findFirst({
      where: { userId: user.id },
      orderBy: [{ isPrimary: "desc" }, { createdAt: "desc" }],
    }),
    prisma.userProfile.findUnique({ where: { userId: user.id } }),
    prisma.skill.findMany({ where: { userId: user.id } }),
  ]);

  if (!job) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  const candidateName = profile?.fullName || user.name || "Candidate";
  const candidateSkills = skills.map((s) => s.name);
  const matchingSkills = match
    ? safeJsonParse<string[]>(match.matchingSkillsJson, [])
    : [];

  const [tailored, coverLetter, answers] = await Promise.all([
    customizeResumeWithAI({
      rawResumeText: primaryResume?.parsedText || "",
      candidateName,
      skills: candidateSkills,
      matchingSkills,
      jobTitle: job.title,
      company: job.company,
      jobDescription: job.description,
    }),
    generateCoverLetterWithAI({
      candidateName,
      candidateSkills,
      experienceYears: profile?.totalExperienceYears || 0,
      currentTitle: profile?.currentTitle,
      resumeSummary: profile?.summary,
      jobTitle: job.title,
      company: job.company,
      jobDescription: job.description,
      matchingSkills,
    }),
    generateApplicationAnswersWithAI({
      candidateName,
      email: profile?.email || user.email,
      location: profile?.location || "",
      experienceYears: profile?.totalExperienceYears || 0,
      skills: candidateSkills,
      jobTitle: job.title,
      company: job.company,
    }),
  ]);

  const resumeFilePath = await saveUserFile(
    user.id,
    "documents",
    `tailored-resume-${job.company}-${job.id.slice(0, 6)}.md`,
    tailored.content
  );
  const coverFilePath = await saveUserFile(
    user.id,
    "documents",
    `cover-letter-${job.company}-${job.id.slice(0, 6)}.md`,
    coverLetter.content
  );

  const application = await prisma.application.create({
    data: {
      userId: user.id,
      jobId: job.id,
      matchId: match?.id || null,
      idempotencyKey,
      status: "Awaiting Approval",
      applyMethod: job.applyMethod,
      documents: {
        create: [
          {
            userId: user.id,
            docType: "tailored_resume",
            title: `Tailored Resume - ${job.title}`,
            content: tailored.content,
            filePath: resumeFilePath,
          },
          {
            userId: user.id,
            docType: "cover_letter",
            title: `Cover Letter - ${job.company}`,
            content: coverLetter.content,
            filePath: coverFilePath,
          },
        ],
      },
      answers: {
        create: answers.map((a) => ({
          question: a.question,
          answer: a.answer,
        })),
      },
      activities: {
        create: {
          userId: user.id,
          action: "prepared_for_approval",
          details: `Prepared tailored resume & cover letter for ${job.title} at ${job.company}.`,
        },
      },
    },
    include: { documents: true, answers: true, job: true },
  });

  return NextResponse.json({ application }, { status: 201 });
}
