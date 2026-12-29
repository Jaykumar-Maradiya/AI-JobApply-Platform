import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { executeOneClickApplyWorkflow } from "@/lib/apply-engine";
import { checkRateLimit } from "@/lib/rate-limit";

export async function GET() {
  const { user, error } = await requireAuth();
  if (error) return error;

  const tasks = await prisma.automationTask.findMany({
    where: { userId: user.id, taskType: "one_click_apply" },
    orderBy: { createdAt: "desc" },
    take: 10,
  });

  return NextResponse.json({ tasks });
}

export async function POST(req: NextRequest) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const rl = checkRateLimit(`one_click:${user.id}`, 4, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Please wait ${rl.retryAfterSeconds}s before running again.` },
      { status: 429 }
    );
  }

  try {
    const body = (await req.json().catch(() => ({}))) as { maxPrepare?: number };
    const result = await executeOneClickApplyWorkflow(user.id, {
      maxPrepare: body.maxPrepare,
    });
    return NextResponse.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to run workflow";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
