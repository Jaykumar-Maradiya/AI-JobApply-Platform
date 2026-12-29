import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { checkOllamaStatus } from "@/lib/ollama";
import { ensureLocalSchedulerStarted } from "@/lib/scheduler";

export async function GET() {
  const { user, error } = await requireAuth();
  if (error) return error;

  ensureLocalSchedulerStarted();

  const [
    totalJobsDiscovered,
    totalMatchingJobs,
    applications,
    resumesCount,
    recentMatches,
    recentTasks,
    ollama,
  ] = await Promise.all([
    prisma.job.count(),
    prisma.jobMatch.count({ where: { userId: user.id, totalScore: { gte: 60 } } }),
    prisma.application.findMany({
      where: { userId: user.id, isArchived: false },
      select: { status: true, createdAt: true },
    }),
    prisma.resume.count({ where: { userId: user.id } }),
    prisma.jobMatch.findMany({
      where: { userId: user.id },
      orderBy: { totalScore: "desc" },
      take: 5,
      include: { job: { include: { source: { select: { name: true } } } } },
    }),
    prisma.automationTask.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    checkOllamaStatus(),
  ]);

  const statusCounts: Record<string, number> = {};
  for (const app of applications) {
    statusCounts[app.status] = (statusCounts[app.status] || 0) + 1;
  }

  const stats = {
    totalJobsDiscovered,
    totalMatchingJobs,
    totalApplications: applications.length,
    awaitingApproval: statusCounts["Awaiting Approval"] || 0,
    applied: statusCounts["Applied"] || 0,
    interviews: (statusCounts["Interview"] || 0) + (statusCounts["Shortlisted"] || 0),
    rejections: statusCounts["Rejected"] || 0,
    offers: statusCounts["Offer Received"] || 0,
    resumesCount,
  };

  const chartData = [
    { name: "Discovered", count: totalJobsDiscovered },
    { name: "Matched", count: totalMatchingJobs },
    { name: "Awaiting Approval", count: stats.awaitingApproval },
    { name: "Applied", count: stats.applied },
    { name: "Interviews", count: stats.interviews },
    { name: "Offers", count: stats.offers },
  ];

  return NextResponse.json({
    stats,
    chartData,
    recentMatches,
    recentTasks,
    ollama: {
      available: ollama.available,
      selectedModel: ollama.selectedModel,
      totalRamGb: ollama.hardware.totalRamGb,
    },
  });
}
