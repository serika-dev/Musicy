import { type NextRequest, NextResponse } from "next/server";
import { APPLICATION_LIMITS, cleanLinks } from "@/lib/artist-studio";
import { prisma } from "@/lib/db";
import { getAuthSession } from "@/lib/mobile-auth";

export const dynamic = "force-dynamic";

const APPLICATION_SELECT = {
  id: true,
  artistName: true,
  bio: true,
  links: true,
  message: true,
  status: true,
  reviewNote: true,
  reviewedAt: true,
  createdAt: true,
  artist: { select: { id: true, name: true, imageUrl: true } },
} as const;

/**
 * GET /api/artist-applications
 * The signed-in listener's applications (newest first) and the artists they
 * already run in Artist Studio.
 */
export async function GET(request: NextRequest) {
  const session = await getAuthSession(request);
  if (!session?.user?.id)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const userId = session.user.id;
  const [applications, artists] = await Promise.all([
    prisma.artistApplication.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: APPLICATION_SELECT,
    }),
    prisma.artist.findMany({
      where: { ownerId: userId },
      orderBy: { name: "asc" },
      select: { id: true, name: true, imageUrl: true, verified: true },
    }),
  ]);
  return NextResponse.json({ applications, artists });
}

/**
 * POST /api/artist-applications
 * { artistName, artistId?, bio?, links?: string[], message? }
 * One open application at a time. artistId claims an artist already in the
 * catalogue that nobody runs yet.
 */
export async function POST(request: NextRequest) {
  const session = await getAuthSession(request);
  if (!session?.user?.id)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const userId = session.user.id;
  const body = (await request.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!body)
    return NextResponse.json({ message: "Invalid body" }, { status: 400 });

  const text = (v: unknown, max: number) =>
    typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;
  const artistName = text(body.artistName, APPLICATION_LIMITS.name);
  if (!artistName)
    return NextResponse.json(
      { message: "Tell us your artist name" },
      { status: 400 },
    );
  const bio = text(body.bio, APPLICATION_LIMITS.bio);
  const message = text(body.message, APPLICATION_LIMITS.message);
  const links = cleanLinks(body.links);
  if (links.length === 0)
    return NextResponse.json(
      {
        message:
          "Add at least one link where we can hear your music or see your profile",
      },
      { status: 400 },
    );

  const pending = await prisma.artistApplication.findFirst({
    where: { userId, status: "PENDING" },
    select: { id: true },
  });
  if (pending)
    return NextResponse.json(
      { message: "You already have an application waiting for review" },
      { status: 409 },
    );

  let artistId: string | null = null;
  if (typeof body.artistId === "string" && body.artistId) {
    const artist = await prisma.artist.findUnique({
      where: { id: body.artistId },
      select: { id: true, ownerId: true },
    });
    if (!artist)
      return NextResponse.json(
        { message: "That artist doesn't exist" },
        { status: 400 },
      );
    if (artist.ownerId === userId)
      return NextResponse.json(
        { message: "You already run this artist" },
        { status: 400 },
      );
    if (artist.ownerId)
      return NextResponse.json(
        {
          message:
            "Someone already runs this artist. Contact support if that's a mistake.",
        },
        { status: 409 },
      );
    artistId = artist.id;
  }

  const application = await prisma.artistApplication.create({
    data: { userId, artistName, artistId, bio, links, message },
    select: APPLICATION_SELECT,
  });
  return NextResponse.json({ application }, { status: 201 });
}
