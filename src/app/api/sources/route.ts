import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ensureJobSourcesSeeded } from "@/lib/jobs/seed-sources";

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  await ensureJobSourcesSeeded();
  const sources = await prisma.jobSource.findMany({
    orderBy: [{ category: "asc" }, { name: "asc" }],
    include: {
      _count: { select: { jobs: true } },
    },
  });

  return NextResponse.json({ sources });
}

export async function PATCH(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const body = (await req.json()) as {
    id: string;
    isEnabled?: boolean;
    config?: Record<string, unknown>;
  };

  if (!body.id) {
    return NextResponse.json({ error: "Source id is required" }, { status: 400 });
  }

  const existing = await prisma.jobSource.findUnique({ where: { id: body.id } });
  if (!existing) {
    return NextResponse.json({ error: "Job source not found" }, { status: 404 });
  }

  const updated = await prisma.jobSource.update({
    where: { id: body.id },
    data: {
      isEnabled: body.isEnabled ?? existing.isEnabled,
      configJson: body.config ? JSON.stringify(body.config) : existing.configJson,
      status:
        body.config && existing.status === "requires_configuration"
          ? "available"
          : existing.status,
    },
  });

  return NextResponse.json({ source: updated });
}
