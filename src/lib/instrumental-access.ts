import { type NextRequest, NextResponse } from "next/server";
import { canManageArtist, isAdmin } from "@/lib/artist-studio";
import { prisma } from "@/lib/db";
import { InstrumentalError } from "@/lib/instrumentals";
import { getAuthSession } from "@/lib/mobile-auth";

/** The signed-in user, if they run this track's lead artist (or are an admin). */
export async function trackManager(request: NextRequest, trackId: string) {
  const session = await getAuthSession(request);
  const userId = session?.user?.id;
  if (!userId) throw new InstrumentalError("Unauthorized", 401);
  const track = await prisma.track.findUnique({
    where: { id: trackId },
    select: { artistId: true },
  });
  if (!track) throw new InstrumentalError("Track not found", 404);
  if (!(await canManageArtist(userId, track.artistId)))
    throw new InstrumentalError("Forbidden", 403);
  return { userId, artistId: track.artistId, admin: await isAdmin(userId) };
}

export function instrumentalFailure(e: unknown) {
  if (e instanceof InstrumentalError)
    return NextResponse.json({ message: e.message }, { status: e.status });
  console.error("[instrumentals]", e);
  return NextResponse.json(
    { message: "Something went wrong" },
    { status: 500 },
  );
}
