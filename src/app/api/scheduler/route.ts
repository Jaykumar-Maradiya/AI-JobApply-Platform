import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-helpers";
import { ensureLocalSchedulerStarted, getSchedulerStatus } from "@/lib/scheduler";

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  ensureLocalSchedulerStarted();
  return NextResponse.json(getSchedulerStatus());
}
