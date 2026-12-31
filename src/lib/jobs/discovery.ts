import { prisma } from "@/lib/prisma";
import { getJobAdapter } from "@/lib/jobs/adapters";
import { ensureJobSourcesSeeded } from "@/lib/jobs/seed-sources";
import {
  DEFAULT_MATCHING_WEIGHTS,
  MatchingWeights,
  scoreJobMatch,
} from "@/lib/jobs/matching";
import { safeJsonParse } from "@/lib/utils";

export interface DiscoverySummary {
  sourcesSearched: number;
  jobsDiscovered: number;
  duplicatesRemoved: number;
  relevantJobs: number;
  sourceResults: Array<{
    sourceKey: string;
    sourceName: string;
    fetched: number;
    saved: number;
    error?: string;
  }>;
}

export async function runJobDiscoveryForUser(
  userId: string,
  options?: { keywords?: string[]; locations?: string[]; limitPerSource?: number }
): Promise<DiscoverySummary> {
  await ensureJobSourcesSeeded();

  const [sources, profile, skills, educations, preference, primaryResume, weightsSetting] =
    await Promise.all([
      prisma.jobSource.findMany({ where: { isEnabled: true } }),
      prisma.userProfile.findUnique({ where: { userId } }),
      prisma.skill.findMany({ where: { userId } }),
      prisma.education.findMany({ where: { userId } }),
      prisma.jobPreference.findUnique({ where: { userId } }),
      prisma.resume.findFirst({
        where: { userId },
        orderBy: [{ isPrimary: "desc" }, { createdAt: "desc" }],
      }),
      prisma.systemSetting.findUnique({ where: { key: "matching_weights" } }),
    ]);

  const weights: MatchingWeights = weightsSetting
    ? safeJsonParse<MatchingWeights>(weightsSetting.valueJson, DEFAULT_MATCHING_WEIGHTS)
    : DEFAULT_MATCHING_WEIGHTS;

  const prefTitles = safeJsonParse<string[]>(preference?.jobTitlesJson, []);
  const prefLocations = safeJsonParse<string[]>(preference?.locationsJson, []);
  const effectiveLocations =
    options?.locations && options.locations.length > 0
      ? options.locations
      : prefLocations.length > 0
        ? prefLocations
        : [
            "India",
            "Bengaluru",
            "Bangalore",
            "Mumbai",
            "Hyderabad",
            "Pune",
            "Delhi",
            "Gurgaon",
            "Gurugram",
            "Noida",
            "Chennai",
          ];
  const prefSkills = safeJsonParse<string[]>(preference?.skillsJson, []);
  const allCandidateSkills = Array.from(
    new Set([...skills.map((s) => s.name), ...prefSkills])
  );

  const roleKeywords = Array.from(
    new Set([
      ...(profile?.currentTitle ? [profile.currentTitle] : []),
      ...prefTitles,
    ])
  ).filter(Boolean);

  const searchKeywords =
    options?.keywords && options.keywords.length > 0
      ? options.keywords
      : roleKeywords.length > 0
        ? roleKeywords
        : allCandidateSkills.slice(0, 3);

  const existingJobs = await prisma.job.findMany({ select: { dedupeHash: true } });
  const existingHashes = new Set(existingJobs.map((j) => j.dedupeHash));

  let sourcesSearched = 0;
  let jobsDiscovered = 0;
  let duplicatesRemoved = 0;
  let relevantJobs = 0;
  const oneMonthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const sourceResults: DiscoverySummary["sourceResults"] = [];

  for (const source of sources) {
    const adapter = getJobAdapter(source.key);
    if (!adapter || adapter.category === "manual_only" || adapter.category === "india_public") {
      continue;
    }

    sourcesSearched += 1;
    const config = safeJsonParse<Record<string, unknown>>(source.configJson, {});
    let fetchedCount = 0;
    let savedCount = 0;

    try {
      const rawJobs = await adapter.searchJobs(
        {
          keywords: searchKeywords,
          locations: effectiveLocations,
          limit: options?.limitPerSource || 15,
        },
        config
      );
      fetchedCount = rawJobs.length;

      for (const raw of rawJobs) {
        const normalized = adapter.normalizeJob(raw);
        if (!normalized || !adapter.validateJob(normalized)) continue;

        // Only keep jobs posted within the last 1 month (30 days) to today
        if (normalized.postedAt && normalized.postedAt < oneMonthAgo) {
          continue;
        }

        if (adapter.checkDuplicate(normalized, existingHashes)) {
          duplicatesRemoved += 1;
          continue;
        }

        existingHashes.add(normalized.dedupeHash);
        const createdJob = await prisma.job.create({
          data: {
            sourceId: source.id,
            externalId: normalized.externalId,
            dedupeHash: normalized.dedupeHash,
            title: normalized.title,
            company: normalized.company,
            location: normalized.location,
            workMode: normalized.workMode,
            employmentType: normalized.employmentType,
            salaryMin: normalized.salaryMin,
            salaryMax: normalized.salaryMax,
            salaryCurrency: normalized.salaryCurrency,
            salaryText: normalized.salaryText,
            description: normalized.description,
            requirementsJson: JSON.stringify(normalized.requirements),
            skillsJson: JSON.stringify(normalized.skills),
            experienceMin: normalized.experienceMin,
            experienceMax: normalized.experienceMax,
            educationReq: normalized.educationReq,
            postedAt: normalized.postedAt,
            applyUrl: normalized.applyUrl,
            applyMethod: normalized.applyMethod,
            rawJson: normalized.rawJson,
          },
        });
        jobsDiscovered += 1;
        savedCount += 1;

        const matchResult = await scoreJobMatch(
          {
            skills: allCandidateSkills,
            experienceYears: profile?.totalExperienceYears || 0,
            currentTitle: profile?.currentTitle,
            resumeText: primaryResume?.parsedText,
            educationDegrees: educations.map((e) => e.degree || e.institution),
            preferredTitles: prefTitles,
            preferredLocations: prefLocations,
            preferredWorkModes: safeJsonParse<string[]>(preference?.workModesJson, []),
            preferredEmploymentTypes: safeJsonParse<string[]>(
              preference?.employmentTypesJson,
              []
            ),
            expectedSalaryMin: preference?.expectedSalaryMin,
            excludedCompanies: safeJsonParse<string[]>(
              preference?.excludedCompaniesJson,
              []
            ),
          },
          createdJob,
          weights
        );

        await prisma.jobMatch.upsert({
          where: { userId_jobId: { userId, jobId: createdJob.id } },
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
            userId,
            jobId: createdJob.id,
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

        if (
          matchResult.eligibilityPassed &&
          matchResult.totalScore >= (preference?.minMatchScore ?? 60)
        ) {
          relevantJobs += 1;
        }
      }

      await prisma.jobSource.update({
        where: { id: source.id },
        data: { status: "connected", lastCheckedAt: new Date(), lastError: null },
      });

      sourceResults.push({
        sourceKey: source.key,
        sourceName: source.name,
        fetched: fetchedCount,
        saved: savedCount,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Source fetch failed";
      await prisma.jobSource.update({
        where: { id: source.id },
        data: { status: "temporarily_unavailable", lastCheckedAt: new Date(), lastError: msg },
      });
      sourceResults.push({
        sourceKey: source.key,
        sourceName: source.name,
        fetched: 0,
        saved: 0,
        error: msg,
      });
    }
  }

  // Also score any existing un-scored jobs in DB for this user
  const unscoredJobs = await prisma.job.findMany({
    where: {
      matches: { none: { userId } },
    },
    take: 50,
  });

  for (const job of unscoredJobs) {
    const matchResult = await scoreJobMatch(
      {
        skills: allCandidateSkills,
        experienceYears: profile?.totalExperienceYears || 0,
        currentTitle: profile?.currentTitle,
        resumeText: primaryResume?.parsedText,
        educationDegrees: educations.map((e) => e.degree || e.institution),
        preferredTitles: prefTitles,
        preferredLocations: prefLocations,
        preferredWorkModes: safeJsonParse<string[]>(preference?.workModesJson, []),
        preferredEmploymentTypes: safeJsonParse<string[]>(
          preference?.employmentTypesJson,
          []
        ),
        expectedSalaryMin: preference?.expectedSalaryMin,
        excludedCompanies: safeJsonParse<string[]>(preference?.excludedCompaniesJson, []),
      },
      job,
      weights
    );

    await prisma.jobMatch.create({
      data: {
        userId,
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
  }

  if (relevantJobs > 0) {
    await prisma.notification.create({
      data: {
        userId,
        type: "match",
        title: `${relevantJobs} new matching job(s) discovered`,
        message: `Searched ${sourcesSearched} free public job sources and found ${relevantJobs} relevant matches.`,
        link: "/dashboard/matches",
      },
    });
  }

  return {
    sourcesSearched,
    jobsDiscovered,
    duplicatesRemoved,
    relevantJobs,
    sourceResults,
  };
}
