import { type NextRequest, NextResponse } from "next/server";
import { claimJob, isWorker } from "@/lib/separation";

export const dynamic = "force-dynamic";

/**
 * POST {worker, busy?}: the next song to remove vocals from, or {job: null}.
 * A busy worker only says it's still there.
 */
export async function POST(request: NextRequest) {
  if (!isWorker(request.headers.get("authorization")))
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const { worker, busy } = await request.json().catch(() => ({}));
  if (typeof worker !== "string" || !worker || worker.length > 100)
    return NextResponse.json(
      { message: "worker is required" },
      { status: 400 },
    );
  return NextResponse.json({
    job: await claimJob(worker, busy === true),
  });
}
