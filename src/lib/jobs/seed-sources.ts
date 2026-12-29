import { prisma } from "@/lib/prisma";
import { ALL_JOB_ADAPTERS } from "@/lib/jobs/adapters";

export async function ensureJobSourcesSeeded() {
  for (const adapter of ALL_JOB_ADAPTERS) {
    const defaultConfig =
      adapter.key === "greenhouse"
        ? JSON.stringify({ boards: ["vercel", "figma"] })
        : "{}";

    await prisma.jobSource.upsert({
      where: { key: adapter.key },
      update: {
        name: adapter.name,
        category: adapter.category,
        baseUrl: adapter.baseUrl,
        supportsAutoApply: adapter.supportsAutoApply,
        requiresConfig: adapter.requiresConfig,
        policyNotes: adapter.policyNotes,
      },
      create: {
        key: adapter.key,
        name: adapter.name,
        category: adapter.category,
        baseUrl: adapter.baseUrl,
        status: adapter.defaultStatus,
        isEnabled: adapter.category === "public_api" || adapter.key === "greenhouse",
        supportsAutoApply: adapter.supportsAutoApply,
        requiresConfig: adapter.requiresConfig,
        policyNotes: adapter.policyNotes,
        configJson: defaultConfig,
      },
    });
  }
}
