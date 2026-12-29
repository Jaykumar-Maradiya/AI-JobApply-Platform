import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { deleteLocalFile } from "@/lib/storage";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const { id } = await context.params;
  const resume = await prisma.resume.findFirst({
    where: { id, userId: user.id },
    include: {
      analyses: { orderBy: { createdAt: "desc" } },
      versions: { orderBy: { versionNumber: "desc" } },
    },
  });

  if (!resume) {
    return NextResponse.json({ error: "Resume not found" }, { status: 404 });
  }

  return NextResponse.json({ resume });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const { id } = await context.params;
  const existing = await prisma.resume.findFirst({
    where: { id, userId: user.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Resume not found" }, { status: 404 });
  }

  const body = (await req.json()) as {
    title?: string;
    isPrimary?: boolean;
    parsedData?: Record<string, unknown>;
  };

  if (body.isPrimary) {
    await prisma.resume.updateMany({
      where: { userId: user.id },
      data: { isPrimary: false },
    });
  }

  const updated = await prisma.resume.update({
    where: { id },
    data: {
      title: body.title?.trim() || existing.title,
      isPrimary: body.isPrimary ?? existing.isPrimary,
      parsedDataJson: body.parsedData
        ? JSON.stringify(body.parsedData)
        : existing.parsedDataJson,
    },
  });

  return NextResponse.json({ resume: updated });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const { id } = await context.params;
  const existing = await prisma.resume.findFirst({
    where: { id, userId: user.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Resume not found" }, { status: 404 });
  }

  await deleteLocalFile(existing.filePath);
  await prisma.resume.delete({ where: { id } });

  return NextResponse.json({ success: true });
}
