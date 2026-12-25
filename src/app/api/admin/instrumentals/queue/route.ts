import { type NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/artist-studio";
import { getAuthSession } from "@/lib/mobile-auth";
import {
  clearQueue,
  queueBacklog,
  queueStatus,
  separationEnabled,
} from "@/lib/separation";

export const dynamic = "force-dynamic";

async function refuse(request: NextRequest) {
  const session = await getAuthSession(request);
  if (!session?.user?.id)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  if (!(await isAdmin(session.user.id)))
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  return null;
}

/** GET: how vocal removal is doing. */
export async function GET(request: NextRequest) {
  return (await refuse(request)) ?? NextResponse.json(await queueStatus());
}

/** POST {scope: "popular" | "all"}: queue songs that have no instrumental. */
export async function POST(request: NextRequest) {
  const no = await refuse(request);
  if (no) return no;
  const { scope } = await request.json().catch(() => ({}));
  if (scope !== "popular" && scope !== "all")
    return NextResponse.json(
      { message: "scope must be popular or all" },
      { status: 400 },
    );
  if (!separationEnabled())
    return NextResponse.json(
      { message: "Vocal removal isn't set up yet" },
      { status: 409 },
    );
  const queued = await queueBacklog(scope);
  return NextResponse.json({ queued, ...(await queueStatus()) });
}

/** DELETE: empty the queue. Songs already being worked on finish. */
export async function DELETE(request: NextRequest) {
  const no = await refuse(request);
  if (no) return no;
  const removed = await clearQueue();
  return NextResponse.json({ removed, ...(await queueStatus()) });
}
