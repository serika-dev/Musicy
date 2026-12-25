import { type NextRequest, NextResponse } from "next/server";
import {
  completeJob,
  extendLease,
  failJob,
  isWorker,
  releaseJob,
} from "@/lib/separation";

export const dynamic = "force-dynamic";

/**
 * POST, one of:
 *   {worker, action: "extend"}      still working on it
 *   {worker, action: "release"}     put it back, doesn't count as a try
 *   {worker, action: "fail", error}
 *   {worker, action: "complete", model, duration, sampleRate, noVocals?}
 * 409 means the job is no longer this worker's.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!isWorker(request.headers.get("authorization")))
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const b = await request.json().catch(() => ({}));
  const bad = (message: string) =>
    NextResponse.json({ message }, { status: 400 });
  if (typeof b.worker !== "string" || !b.worker)
    return bad("worker is required");

  let ok: boolean;
  switch (b.action) {
    case "extend":
      ok = await extendLease(id, b.worker);
      break;
    case "release":
      ok = await releaseJob(id, b.worker);
      break;
    case "fail":
      ok = await failJob(id, b.worker, String(b.error ?? "Unknown error"));
      break;
    case "complete":
      if (
        typeof b.model !== "string" ||
        !Number.isFinite(b.duration) ||
        !Number.isFinite(b.sampleRate)
      )
        return bad("model, duration and sampleRate are required");
      try {
        ok = await completeJob(id, b.worker, {
          model: b.model,
          duration: b.duration,
          sampleRate: b.sampleRate,
          noVocals: b.noVocals === true,
        });
      } catch (e) {
        return bad(e instanceof Error ? e.message : "Couldn't finish the job");
      }
      break;
    default:
      return bad("Unknown action");
  }
  return ok
    ? NextResponse.json({ ok })
    : NextResponse.json({ message: "Not your job any more" }, { status: 409 });
}
