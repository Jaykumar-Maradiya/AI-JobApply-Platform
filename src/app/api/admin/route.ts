import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { DEFAULT_MATCHING_WEIGHTS } from "@/lib/jobs/matching";
import { checkOllamaStatus } from "@/lib/ollama";
import { ensureJobSourcesSeeded } from "@/lib/jobs/seed-sources";

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  await ensureJobSourcesSeeded();

  const [users, sources, tasks, logs, weightsSetting, modelSetting] = await Promise.all([
    prisma.user.findMany({
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        createdAt: true,
        _count: { select: { resumes: true, applications: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.jobSource.findMany({
      include: { _count: { select: { jobs: true } } },
      orderBy: { name: "asc" },
    }),
    prisma.automationTask.findMany({
      orderBy: { createdAt: "desc" },
      take: 25,
      include: { user: { select: { email: true } } },
    }),
    prisma.systemLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.systemSetting.findUnique({ where: { key: "matching_weights" } }),
    prisma.systemSetting.findUnique({ where: { key: "ai_selected_model" } }),
  ]);

  const preferredModel = modelSetting ? JSON.parse(modelSetting.valueJson) : undefined;
  const ollama = await checkOllamaStatus(preferredModel);

  return NextResponse.json({
    users,
    sources,
    tasks,
    logs,
    matchingWeights: weightsSetting
      ? JSON.parse(weightsSetting.valueJson)
      : DEFAULT_MATCHING_WEIGHTS,
    ollama,
  });
}

export async function PATCH(req: NextRequest) {
  const { user, error } = await requireAdmin();
  if (error) return error;

  const body = (await req.json()) as {
    matchingWeights?: Record<string, number>;
    selectedModel?: string;
    userId?: string;
    userRole?: "USER" | "ADMIN";
  };

  if (body.matchingWeights) {
    await prisma.systemSetting.upsert({
      where: { key: "matching_weights" },
      update: { valueJson: JSON.stringify(body.matchingWeights) },
      create: {
        key: "matching_weights",
        valueJson: JSON.stringify(body.matchingWeights),
      },
    });
  }

  if (body.selectedModel) {
    await prisma.systemSetting.upsert({
      where: { key: "ai_selected_model" },
      update: { valueJson: JSON.stringify(body.selectedModel) },
      create: {
        key: "ai_selected_model",
        valueJson: JSON.stringify(body.selectedModel),
      },
    });
  }

  if (body.userId && body.userRole && body.userId !== user.id) {
    await prisma.user.update({
      where: { id: body.userId },
      data: { role: body.userRole },
    });
  }

  return NextResponse.json({ success: true });
}
