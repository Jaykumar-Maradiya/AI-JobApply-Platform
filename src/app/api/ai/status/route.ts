import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-helpers";
import { checkOllamaStatus } from "@/lib/ollama";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  const setting = await prisma.systemSetting.findUnique({
    where: { key: "ai_selected_model" },
  });
  const preferredModel = setting ? JSON.parse(setting.valueJson) : undefined;
  const status = await checkOllamaStatus(preferredModel);
  return NextResponse.json(status);
}

export async function POST(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const body = (await req.json()) as { selectedModel?: string };
  if (!body.selectedModel || typeof body.selectedModel !== "string") {
    return NextResponse.json({ error: "selectedModel is required" }, { status: 400 });
  }

  await prisma.systemSetting.upsert({
    where: { key: "ai_selected_model" },
    update: { valueJson: JSON.stringify(body.selectedModel) },
    create: { key: "ai_selected_model", valueJson: JSON.stringify(body.selectedModel) },
  });

  const status = await checkOllamaStatus(body.selectedModel);
  return NextResponse.json(status);
}
