import { prisma } from "@/lib/prisma";
import { runJobDiscoveryForUser } from "@/lib/jobs/discovery";

const globalForScheduler = globalThis as unknown as {
  jobSchedulerTimer?: NodeJS.Timeout;
  lastSchedulerTick?: string;
};

const INTERVAL_MS: Record<string, number> = {
  "6h": 6 * 60 * 60 * 1000,
  "12h": 12 * 60 * 60 * 1000,
  daily: 24 * 60 * 60 * 1000,
};

export function ensureLocalSchedulerStarted() {
  if (globalForScheduler.jobSchedulerTimer) return;

  // Check every 15 minutes whether any user's scheduled discovery interval is due
  globalForScheduler.jobSchedulerTimer = setInterval(async () => {
    globalForScheduler.lastSchedulerTick = new Date().toISOString();
    try {
      const prefs = await prisma.jobPreference.findMany({
        where: { scheduleInterval: { in: ["6h", "12h", "daily"] } },
      });

      for (const pref of prefs) {
        const interval = INTERVAL_MS[pref.scheduleInterval];
        if (!interval) continue;

        const lastTask = await prisma.automationTask.findFirst({
          where: { userId: pref.userId, taskType: "scheduled_discovery" },
          orderBy: { createdAt: "desc" },
        });

        const elapsed = lastTask
          ? Date.now() - lastTask.createdAt.getTime()
          : Infinity;

        if (elapsed >= interval) {
          const task = await prisma.automationTask.create({
            data: {
              userId: pref.userId,
              taskType: "scheduled_discovery",
              status: "running",
              startedAt: new Date(),
            },
          });
          try {
            const summary = await runJobDiscoveryForUser(pref.userId);
            await prisma.automationTask.update({
              where: { id: task.id },
              data: {
                status: "completed",
                completedAt: new Date(),
                resultJson: JSON.stringify(summary),
              },
            });
          } catch (err) {
            await prisma.automationTask.update({
              where: { id: task.id },
              data: {
                status: "failed",
                completedAt: new Date(),
                error: err instanceof Error ? err.message : "Scheduled discovery failed",
              },
            });
          }
        }
      }
    } catch {
      // Keep scheduler alive
    }
  }, 15 * 60 * 1000);
}

export function getSchedulerStatus() {
  return {
    running: Boolean(globalForScheduler.jobSchedulerTimer),
    lastTick: globalForScheduler.lastSchedulerTick || null,
    note: "Scheduled tasks run locally inside the Node.js process and stop when your computer or application is shut down. Recurring jobs only discover & match jobs; they never auto-submit applications.",
  };
}
