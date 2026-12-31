import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { runJobDiscoveryForUser } from "@/lib/jobs/discovery";
import {
  customizeResumeWithAI,
  generateApplicationAnswersWithAI,
  generateCoverLetterWithAI,
} from "@/lib/ollama";
import { getJobAdapter } from "@/lib/jobs/adapters";
import { saveUserFile } from "@/lib/storage";
import { safeJsonParse } from "@/lib/utils";
import { isJobMatchingResumeRole } from "@/lib/jobs/matching";

export interface OneClickApplyProgress {
  sourcesSearched: number;
  jobsDiscovered: number;
  duplicatesRemoved: number;
  relevantJobs: number;
  applicationsPrepared: number;
  applicationsAwaitingApproval: number;
  submittedApplications: number;
  failedApplications: number;
}

export async function executeOneClickApplyWorkflow(
  userId: string,
  options?: { maxPrepare?: number }
): Promise<{ taskId: string; progress: OneClickApplyProgress }> {
  const task = await prisma.automationTask.create({
    data: {
      userId,
      taskType: "one_click_apply",
      status: "running",
      startedAt: new Date(),
      progressJson: JSON.stringify({
        sourcesSearched: 0,
        jobsDiscovered: 0,
        duplicatesRemoved: 0,
        relevantJobs: 0,
        applicationsPrepared: 0,
        applicationsAwaitingApproval: 0,
        submittedApplications: 0,
        failedApplications: 0,
      }),
    },
  });

  const progress: OneClickApplyProgress = {
    sourcesSearched: 0,
    jobsDiscovered: 0,
    duplicatesRemoved: 0,
    relevantJobs: 0,
    applicationsPrepared: 0,
    applicationsAwaitingApproval: 0,
    submittedApplications: 0,
    failedApplications: 0,
  };

  try {
    const [primaryResume, profile, skills, preference, modelSetting] = await Promise.all([
      prisma.resume.findFirst({
        where: { userId },
        orderBy: [{ isPrimary: "desc" }, { createdAt: "desc" }],
      }),
      prisma.userProfile.findUnique({ where: { userId } }),
      prisma.skill.findMany({ where: { userId } }),
      prisma.jobPreference.findUnique({ where: { userId } }),
      prisma.systemSetting.findUnique({ where: { key: "ai_selected_model" } }),
    ]);

    if (!primaryResume) {
      throw new Error("Please upload a resume before running Find New Jobs & Apply.");
    }

    const preferredModel = modelSetting ? JSON.parse(modelSetting.valueJson) : undefined;
    const minMatchScore = preference?.minMatchScore ?? 60;
    const maxPrepare = options?.maxPrepare ?? 8;

    // Step 1-7: Discover & score jobs
    const discovery = await runJobDiscoveryForUser(userId);
    progress.sourcesSearched = discovery.sourcesSearched;
    progress.jobsDiscovered = discovery.jobsDiscovered;
    progress.duplicatesRemoved = discovery.duplicatesRemoved;

    const oneMonthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    // Load eligible matched jobs from the last 1 month (30 days) that do not yet have an application
    const rawCandidateMatches = await prisma.jobMatch.findMany({
      where: {
        userId,
        eligibilityPassed: true,
        totalScore: { gte: minMatchScore },
        job: {
          applications: { none: { userId } },
          OR: [{ postedAt: { gte: oneMonthAgo } }, { postedAt: null }],
        },
      },
      orderBy: { totalScore: "desc" },
      take: maxPrepare * 4,
      include: {
        job: { include: { source: true } },
      },
    });

    const candidateSkills = skills.map((s) => s.name);
    const prefTitles = safeJsonParse<string[]>(preference?.jobTitlesJson, []);
    const resumeRoleTitles = Array.from(
      new Set([
        ...(profile?.currentTitle ? [profile.currentTitle] : []),
        ...prefTitles,
      ])
    ).filter(Boolean);

    // Strictly filter to ONLY jobs matching the candidate's resume job role
    const candidateMatches = rawCandidateMatches
      .filter((m) =>
        isJobMatchingResumeRole(m.job.title, resumeRoleTitles, candidateSkills)
      )
      .slice(0, maxPrepare);

    progress.relevantJobs = candidateMatches.length;

    const candidateName = profile?.fullName || "Candidate";
    const candidateEmail = profile?.email || "";
    const experienceYears = profile?.totalExperienceYears || 0;

    for (const match of candidateMatches) {
      const idempotencyKey = crypto
        .createHash("sha256")
        .update(`${userId}:${match.jobId}`)
        .digest("hex");

      // Idempotency guard against duplicate submissions
      const existingApp = await prisma.application.findUnique({
        where: { idempotencyKey },
      });
      if (existingApp) continue;

      try {
        const matchingSkills = safeJsonParse<string[]>(match.matchingSkillsJson, []);

        const [tailored, coverLetter, answers] = await Promise.all([
          customizeResumeWithAI({
            rawResumeText: primaryResume.parsedText || "",
            candidateName,
            skills: candidateSkills,
            matchingSkills,
            jobTitle: match.job.title,
            company: match.job.company,
            jobDescription: match.job.description,
            preferredModel,
          }),
          generateCoverLetterWithAI({
            candidateName,
            candidateSkills,
            experienceYears,
            currentTitle: profile?.currentTitle,
            resumeSummary: profile?.summary,
            jobTitle: match.job.title,
            company: match.job.company,
            jobDescription: match.job.description,
            matchingSkills,
            preferredModel,
          }),
          generateApplicationAnswersWithAI({
            candidateName,
            email: candidateEmail,
            location: profile?.location || "",
            experienceYears,
            skills: candidateSkills,
            jobTitle: match.job.title,
            company: match.job.company,
            preferredModel,
          }),
        ]);

        const resumeFilePath = await saveUserFile(
          userId,
          "documents",
          `tailored-resume-${match.job.company}-${match.job.id.slice(0, 6)}.md`,
          tailored.content
        );
        const coverFilePath = await saveUserFile(
          userId,
          "documents",
          `cover-letter-${match.job.company}-${match.job.id.slice(0, 6)}.md`,
          coverLetter.content
        );

        const latestVersion = await prisma.resumeVersion.findFirst({
          where: { resumeId: primaryResume.id },
          orderBy: { versionNumber: "desc" },
        });
        const resumeVersion = await prisma.resumeVersion.create({
          data: {
            resumeId: primaryResume.id,
            userId,
            versionNumber: (latestVersion?.versionNumber || 1) + 1,
            label: `Tailored for ${match.job.title} @ ${match.job.company}`,
            parsedDataJson: primaryResume.parsedDataJson,
            customizedForJobId: match.jobId,
            filePath: resumeFilePath,
          },
        });

        const adapter = getJobAdapter(match.job.source.key);
        let status = "Awaiting Approval";
        let appliedAt: Date | null = null;
        let externalRef: string | null = null;

        if (adapter && adapter.supportsAutoApply) {
          const prepared = adapter.prepareApplication(
            {
              externalId: match.job.externalId || match.job.id,
              dedupeHash: match.job.dedupeHash,
              title: match.job.title,
              company: match.job.company,
              location: match.job.location || "",
              workMode: match.job.workMode as "remote" | "hybrid" | "onsite",
              employmentType: match.job.employmentType as
                | "full-time"
                | "part-time"
                | "contract"
                | "internship",
              salaryMin: match.job.salaryMin,
              salaryMax: match.job.salaryMax,
              salaryCurrency: match.job.salaryCurrency,
              salaryText: match.job.salaryText,
              description: match.job.description,
              requirements: [],
              skills: matchingSkills,
              experienceMin: match.job.experienceMin,
              experienceMax: match.job.experienceMax,
              educationReq: match.job.educationReq,
              postedAt: match.job.postedAt,
              applyUrl: match.job.applyUrl,
              applyMethod: match.job.applyMethod as
                | "greenhouse_api"
                | "lever_api"
                | "external_link"
                | "manual_only",
              rawJson: match.job.rawJson,
              id: match.job.id,
            },
            {
              candidateName,
              candidateEmail,
              coverLetter: coverLetter.content,
              tailoredResume: tailored.content,
              answers,
            }
          );
          const result = await adapter.submitApplication(prepared);
          if (result.submitted) {
            status = "Applied";
            appliedAt = new Date();
            externalRef = result.externalRef || null;
            progress.submittedApplications += 1;
          } else {
            status = "Awaiting Approval";
            progress.applicationsAwaitingApproval += 1;
          }
        } else {
          status = "Awaiting Approval";
          progress.applicationsAwaitingApproval += 1;
        }

        await prisma.application.create({
          data: {
            userId,
            jobId: match.jobId,
            matchId: match.id,
            resumeVersionId: resumeVersion.id,
            idempotencyKey,
            status,
            applyMethod: match.job.applyMethod,
            appliedAt,
            externalRef,
            documents: {
              create: [
                {
                  userId,
                  docType: "tailored_resume",
                  title: `Tailored Resume - ${match.job.title}`,
                  content: tailored.content,
                  filePath: resumeFilePath,
                },
                {
                  userId,
                  docType: "cover_letter",
                  title: `Cover Letter - ${match.job.company}`,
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
                userId,
                action: status === "Applied" ? "submitted" : "prepared_for_approval",
                details:
                  status === "Applied"
                    ? `Submitted automatically via permitted API.`
                    : `Tailored resume, cover letter, and answers prepared. Sent to Approval Queue for user confirmation at ${match.job.applyUrl}.`,
              },
            },
          },
        });

        progress.applicationsPrepared += 1;
      } catch (err) {
        progress.failedApplications += 1;
        await prisma.systemLog.create({
          data: {
            level: "error",
            category: "one_click_apply",
            message: `Failed preparing application for ${match.job.title}: ${
              err instanceof Error ? err.message : "Unknown error"
            }`,
            userId,
          },
        });
      }
    }

    if (progress.applicationsAwaitingApproval > 0) {
      await prisma.notification.create({
        data: {
          userId,
          type: "approval",
          title: `${progress.applicationsAwaitingApproval} application(s) awaiting approval`,
          message: `Tailored resumes and cover letters are ready. Review and submit via the original job links.`,
          link: "/dashboard/apply",
        },
      });
    }

    await prisma.automationTask.update({
      where: { id: task.id },
      data: {
        status: "completed",
        completedAt: new Date(),
        progressJson: JSON.stringify(progress),
        resultJson: JSON.stringify(discovery),
      },
    });

    return { taskId: task.id, progress };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Workflow failed";
    await prisma.automationTask.update({
      where: { id: task.id },
      data: {
        status: "failed",
        completedAt: new Date(),
        error: msg,
        progressJson: JSON.stringify(progress),
      },
    });
    await prisma.notification.create({
      data: {
        userId,
        type: "error",
        title: "One-Click Apply workflow failed",
        message: msg,
        link: "/dashboard/apply",
      },
    });
    throw err;
  }
}
