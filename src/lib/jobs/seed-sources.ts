import { prisma } from "@/lib/prisma";
import { ALL_JOB_ADAPTERS } from "@/lib/jobs/adapters";

export async function ensureJobSourcesSeeded() {
  for (const adapter of ALL_JOB_ADAPTERS) {
    const defaultConfig =
      adapter.key === "greenhouse"
        ? JSON.stringify({ boards: ["groww", "stripe", "rubrik", "databricks", "gitlab"] })
        : adapter.key === "lever"
          ? JSON.stringify({ companies: ["cred", "meesho", "zeta"] })
          : "{}";

    const existing = await prisma.jobSource.findUnique({ where: { key: adapter.key } });
    const shouldUpgradeDefaultBoards =
      adapter.key === "greenhouse" &&
      existing?.configJson === JSON.stringify({ boards: ["vercel", "figma"] });
    const shouldEnableLever =
      adapter.key === "lever" && existing?.configJson === "{}" && !existing.isEnabled;

    await prisma.jobSource.upsert({
      where: { key: adapter.key },
      update: {
        name: adapter.name,
        category: adapter.category,
        baseUrl: adapter.baseUrl,
        supportsAutoApply: adapter.supportsAutoApply,
        requiresConfig: adapter.requiresConfig,
        policyNotes: adapter.policyNotes,
        ...(shouldUpgradeDefaultBoards ? { configJson: defaultConfig } : {}),
        ...(shouldEnableLever
          ? { configJson: defaultConfig, isEnabled: true, status: "connected" }
          : {}),
      },
      create: {
        key: adapter.key,
        name: adapter.name,
        category: adapter.category,
        baseUrl: adapter.baseUrl,
        status: adapter.defaultStatus,
        isEnabled:
          adapter.category === "public_api" ||
          adapter.key === "greenhouse" ||
          adapter.key === "lever",
        supportsAutoApply: adapter.supportsAutoApply,
        requiresConfig: adapter.requiresConfig,
        policyNotes: adapter.policyNotes,
        configJson: defaultConfig,
      },
    });
  }
}
