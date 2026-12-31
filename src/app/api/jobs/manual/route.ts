import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ensureJobSourcesSeeded } from "@/lib/jobs/seed-sources";
import {
  computeJobDedupeHash,
  extractExperienceRange,
  extractJobSkills,
} from "@/lib/jobs/normalize";
import { DEFAULT_MATCHING_WEIGHTS, scoreJobMatch } from "@/lib/jobs/matching";
import { safeJsonParse } from "@/lib/utils";

const manualJobSchema = z.object({
  title: z.string().trim().min(2),
  company: z.string().trim().min(1),
  location: z.string().trim().default("India"),
  applyUrl: z.string().trim().url(),
  description: z.string().trim().min(20),
  sourceKey: z.enum(["linkedin", "indeed", "naukri", "india_ncs", "other"]).default("other"),
  workMode: z.enum(["remote", "hybrid", "onsite"]).default("onsite"),
});

export async function POST(req: NextRequest) {
  const { user, error } = await requireAuth();
  if (error) return error;

  try {
    const body = await req.json();
    const parsed = manualJobSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid job details" },
        { status: 400 }
      );
    }

    await ensureJobSourcesSeeded();
    const sourceKey =
      parsed.data.sourceKey === "other" ? "india_ncs" : parsed.data.sourceKey;
    const source = await prisma.jobSource.findUnique({ where: { key: sourceKey } });
    if (!source) {
      return NextResponse.json({ error: "Source not found" }, { status: 404 });
    }

    const dedupeHash = computeJobDedupeHash(
      parsed.data.title,
      parsed.data.company,
      parsed.data.applyUrl
    );
    const exp = extractExperienceRange(parsed.data.description);
    const skills = extractJobSkills(parsed.data.description);

    const job = await prisma.job.upsert({
      where: { dedupeHash },
      update: {
        title: parsed.data.title,
        company: parsed.data.company,
        location: parsed.data.location,
        workMode: parsed.data.workMode,
        description: parsed.data.description,
        skillsJson: JSON.stringify(skills),
      },
      create: {
        sourceId: source.id,
        dedupeHash,
        title: parsed.data.title,
        company: parsed.data.company,
        location: parsed.data.location,
        workMode: parsed.data.workMode,
        employmentType: "full-time",
        description: parsed.data.description,
        skillsJson: JSON.stringify(skills),
        experienceMin: exp.min,
        experienceMax: exp.max,
        postedAt: new Date(),
        applyUrl: parsed.data.applyUrl,
        applyMethod: "manual_only",
      },
    });

    const [profile, userSkills, educations, preference, primaryResume] = await Promise.all([
      prisma.userProfile.findUnique({ where: { userId: user.id } }),
      prisma.skill.findMany({ where: { userId: user.id } }),
      prisma.education.findMany({ where: { userId: user.id } }),
      prisma.jobPreference.findUnique({ where: { userId: user.id } }),
      prisma.resume.findFirst({
        where: { userId: user.id },
        orderBy: [{ isPrimary: "desc" }, { createdAt: "desc" }],
      }),
    ]);

    const matchResult = await scoreJobMatch(
      {
        skills: userSkills.map((s) => s.name),
        experienceYears: profile?.totalExperienceYears || 0,
        currentTitle: profile?.currentTitle,
        resumeText: primaryResume?.parsedText,
        educationDegrees: educations.map((e) => e.degree || e.institution),
        preferredTitles: safeJsonParse<string[]>(preference?.jobTitlesJson, []),
        preferredLocations: safeJsonParse<string[]>(preference?.locationsJson, ["India"]),
        preferredWorkModes: safeJsonParse<string[]>(preference?.workModesJson, []),
        preferredEmploymentTypes: safeJsonParse<string[]>(
          preference?.employmentTypesJson,
          []
        ),
        expectedSalaryMin: preference?.expectedSalaryMin,
        excludedCompanies: safeJsonParse<string[]>(preference?.excludedCompaniesJson, []),
      },
      job,
      DEFAULT_MATCHING_WEIGHTS
    );

    const match = await prisma.jobMatch.upsert({
      where: { userId_jobId: { userId: user.id, jobId: job.id } },
      update: {
        totalScore: matchResult.totalScore,
        category: matchResult.category,
        skillsScore: matchResult.skillsScore,
        experienceScore: matchResult.experienceScore,
        responsibilitiesScore: matchResult.responsibilitiesScore,
        educationScore: matchResult.educationScore,
        locationScore: matchResult.locationScore,
        salaryScore: matchResult.salaryScore,
        employmentTypeScore: matchResult.employmentTypeScore,
        eligibilityPassed: matchResult.eligibilityPassed,
        eligibilityReasonsJson: JSON.stringify(matchResult.eligibilityReasons),
        matchingSkillsJson: JSON.stringify(matchResult.matchingSkills),
        missingSkillsJson: JSON.stringify(matchResult.missingSkills),
        aiReasoning: matchResult.aiReasoning,
      },
      create: {
        userId: user.id,
        jobId: job.id,
        resumeId: primaryResume?.id || null,
        totalScore: matchResult.totalScore,
        category: matchResult.category,
        skillsScore: matchResult.skillsScore,
        experienceScore: matchResult.experienceScore,
        responsibilitiesScore: matchResult.responsibilitiesScore,
        educationScore: matchResult.educationScore,
        locationScore: matchResult.locationScore,
        salaryScore: matchResult.salaryScore,
        employmentTypeScore: matchResult.employmentTypeScore,
        eligibilityPassed: matchResult.eligibilityPassed,
        eligibilityReasonsJson: JSON.stringify(matchResult.eligibilityReasons),
        matchingSkillsJson: JSON.stringify(matchResult.matchingSkills),
        missingSkillsJson: JSON.stringify(matchResult.missingSkills),
        aiReasoning: matchResult.aiReasoning,
      },
    });

    return NextResponse.json({ job, match }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save job" },
      { status: 500 }
    );
  }
}
