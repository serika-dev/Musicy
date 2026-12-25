import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthSession } from "@/lib/mobile-auth";
import { PRIORITY, queueSeparation, separationEnabled } from "@/lib/separation";

export const dynamic = "force-dynamic";

/**
 * ready        play /stream?version=instrumental, `offsetMs` later than the song
 * preparing    in the queue
 * missing      nobody asked for it yet; `request` says whether you may
 * unavailable  an instrumental itself (`instrumental`), or Sing is off for it
 */
type SingState = "ready" | "preparing" | "missing" | "unavailable";

async function look(request: NextRequest, id: string) {
  const [track, session] = await Promise.all([
    prisma.track.findUnique({
      where: { id },
      select: {
        isPublic: true,
        vocalType: true,
        singDisabled: true,
        instrumental: { select: { status: true, offsetMs: true } },
      },
    }),
    getAuthSession(request),
  ]);
  const userId = session?.user?.id;
  if (!track || (!track.isPublic && !userId)) return null;
  const user = userId
    ? await prisma.user.findUnique({
        where: { id: userId },
        select: { isPremium: true, role: true },
      })
    : null;

  const i = track.instrumental;
  const state: SingState =
    track.vocalType === "instrumental" || track.singDisabled
      ? "unavailable"
      : i?.status === "ready"
        ? "ready"
        : i && i.status !== "failed"
          ? "preparing"
          : i || !separationEnabled()
            ? "unavailable"
            : "missing";
  const may = !user
    ? "signin"
    : user.isPremium || user.role === "ADMIN"
      ? "yes"
      : "premium";
  return {
    state,
    offsetMs: i?.offsetMs ?? 0,
    instrumental: track.vocalType === "instrumental" || undefined,
    request: state === "missing" ? may : undefined,
  };
}

type Ctx = { params: Promise<{ id: string }> };

const notFound = () =>
  NextResponse.json({ message: "Track not found" }, { status: 404 });

/** GET: can this track be sung along to? */
export async function GET(request: NextRequest, { params }: Ctx) {
  const info = await look(request, (await params).id);
  return info
    ? NextResponse.json(info, { headers: { "Cache-Control": "no-store" } })
    : notFound();
}

/** POST: ask for an instrumental (Premium). It goes to the front of the queue. */
export async function POST(request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const info = await look(request, id);
  if (!info) return notFound();
  if (info.state !== "missing") return NextResponse.json(info);
  if (info.request === "signin")
    return NextResponse.json(
      { message: "Sign in to ask for this song" },
      { status: 401 },
    );
  if (info.request === "premium")
    return NextResponse.json(
      { message: "Asking for a song needs Premium" },
      { status: 403 },
    );
  if (!(await queueSeparation([id], PRIORITY.asked)))
    return NextResponse.json(
      { message: "This song is too long for Sing" },
      { status: 409 },
    );
  return NextResponse.json(await look(request, id));
}
