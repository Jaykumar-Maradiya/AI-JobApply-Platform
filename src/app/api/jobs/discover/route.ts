import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-helpers";
import { runJobDiscoveryForUser } from "@/lib/jobs/discovery";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const rl = checkRateLimit(`discover:${user.id}`, 6, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Rate limit reached. Retry in ${rl.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      keywords?: string[];
      locations?: string[];
      limitPerSource?: number;
    };

    const summary = await runJobDiscoveryForUser(user.id, body);
    return NextResponse.json({ summary });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Discovery failed";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
