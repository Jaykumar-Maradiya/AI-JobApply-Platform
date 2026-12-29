import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() || "";
  const minScore = parseInt(searchParams.get("minScore") || "0", 10);
  const workMode = searchParams.get("workMode") || "";
  const sourceKey = searchParams.get("source") || "";
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
  const pageSize = Math.min(50, Math.max(1, parseInt(searchParams.get("pageSize") || "20", 10)));

  const matches = await prisma.jobMatch.findMany({
    where: {
      userId: user.id,
      totalScore: { gte: Number.isNaN(minScore) ? 0 : minScore },
      job: {
        ...(q
          ? {
              OR: [
                { title: { contains: q } },
                { company: { contains: q } },
                { location: { contains: q } },
              ],
            }
          : {}),
        ...(workMode ? { workMode } : {}),
        ...(sourceKey ? { source: { key: sourceKey } } : {}),
      },
    },
    orderBy: [{ totalScore: "desc" }, { createdAt: "desc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
    include: {
      job: {
        include: { source: { select: { key: true, name: true } } },
      },
    },
  });

  const total = await prisma.jobMatch.count({
    where: {
      userId: user.id,
      totalScore: { gte: Number.isNaN(minScore) ? 0 : minScore },
    },
  });

  return NextResponse.json({ matches, total, page, pageSize });
}
