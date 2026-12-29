import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";

const VALID_STATUSES = new Set([
  "Discovered",
  "Matched",
  "Ready",
  "Awaiting Approval",
  "Applied",
  "Failed",
  "Interview",
  "Rejected",
  "Shortlisted",
  "Offer Received",
]);

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const { id } = await context.params;
  const application = await prisma.application.findFirst({
    where: { id, userId: user.id },
    include: {
      job: { include: { source: true } },
      match: true,
      documents: true,
      answers: true,
      activities: { orderBy: { createdAt: "desc" } },
    },
  });

  if (!application) {
    return NextResponse.json({ error: "Application not found" }, { status: 404 });
  }

  return NextResponse.json({ application });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const { id } = await context.params;
  const existing = await prisma.application.findFirst({
    where: { id, userId: user.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Application not found" }, { status: 404 });
  }

  const body = (await req.json()) as {
    status?: string;
    notes?: string;
    isArchived?: boolean;
    documentId?: string;
    documentContent?: string;
    answerId?: string;
    answerText?: string;
  };

  if (body.status && !VALID_STATUSES.has(body.status)) {
    return NextResponse.json({ error: "Invalid application status" }, { status: 400 });
  }

  if (body.documentId && typeof body.documentContent === "string") {
    await prisma.applicationDocument.updateMany({
      where: { id: body.documentId, applicationId: id, userId: user.id },
      data: { content: body.documentContent },
    });
  }

  if (body.answerId && typeof body.answerText === "string") {
    await prisma.applicationAnswer.updateMany({
      where: { id: body.answerId, applicationId: id },
      data: { answer: body.answerText, isEdited: true },
    });
  }

  const updated = await prisma.application.update({
    where: { id },
    data: {
      status: body.status ?? existing.status,
      notes: body.notes !== undefined ? body.notes : existing.notes,
      isArchived: body.isArchived !== undefined ? body.isArchived : existing.isArchived,
      appliedAt:
        body.status === "Applied" && !existing.appliedAt
          ? new Date()
          : existing.appliedAt,
    },
    include: { documents: true, answers: true, job: true },
  });

  if (body.status && body.status !== existing.status) {
    await prisma.applicationActivity.create({
      data: {
        applicationId: id,
        userId: user.id,
        action: "status_changed",
        details: `Status changed from ${existing.status} to ${body.status}`,
      },
    });
    await prisma.notification.create({
      data: {
        userId: user.id,
        type: "status",
        title: `Application status: ${body.status}`,
        message: `${updated.job.title} at ${updated.job.company} is now "${body.status}".`,
        link: "/dashboard/applications",
      },
    });
  }

  return NextResponse.json({ application: updated });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const { id } = await context.params;
  const existing = await prisma.application.findFirst({
    where: { id, userId: user.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Application not found" }, { status: 404 });
  }

  await prisma.application.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
