import { type NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/artist-studio";
import { prisma } from "@/lib/db";
import { getAuthSession } from "@/lib/mobile-auth";
import { resolveArtist } from "@/lib/track-import";

export const dynamic = "force-dynamic";

/**
 * PATCH /api/admin/artist-applications/:id
 * { action: "approve" | "reject", note?: string, artistId?: string }
 *
 * Approving hands the applicant an artist: the one they claimed, the one
 * passed as artistId (to link an existing artist), or a new one named as in
 * the application. A same-named catalogue artist is never duplicated: the
 * reviewer gets a 409 and links it explicitly.
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getAuthSession(request);
  if (!session?.user?.id || !(await isAdmin(session.user.id)))
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  const reviewerId = session.user.id;
  const { id } = await params;
  const body = (await request.json().catch(() => ({}))) as {
    action?: string;
    note?: unknown;
    artistId?: unknown;
  };
  const note =
    typeof body.note === "string" && body.note.trim()
      ? body.note.trim().slice(0, 1000)
      : null;

  const app = await prisma.artistApplication.findUnique({ where: { id } });
  if (!app)
    return NextResponse.json(
      { message: "Application not found" },
      { status: 404 },
    );
  if (app.status !== "PENDING")
    return NextResponse.json(
      { message: `Already ${app.status.toLowerCase()}` },
      { status: 409 },
    );

  if (body.action === "reject") {
    const updated = await prisma.artistApplication.update({
      where: { id },
      data: {
        status: "REJECTED",
        reviewNote: note,
        reviewedAt: new Date(),
        reviewedById: reviewerId,
      },
    });
    return NextResponse.json({ application: updated });
  }
  if (body.action !== "approve")
    return NextResponse.json(
      { message: "action must be approve or reject" },
      { status: 400 },
    );

  const targetId =
    (typeof body.artistId === "string" && body.artistId) || app.artistId;

  let artistId: string;
  if (targetId) {
    const artist = await prisma.artist.findUnique({
      where: { id: targetId },
      select: { id: true, ownerId: true, name: true },
    });
    if (!artist)
      return NextResponse.json(
        { message: "Artist not found" },
        { status: 404 },
      );
    if (artist.ownerId && artist.ownerId !== app.userId)
      return NextResponse.json(
        { message: `${artist.name} is already run by another account` },
        { status: 409 },
      );
    await prisma.artist.update({
      where: { id: artist.id },
      data: { ownerId: app.userId, verified: true },
    });
    // Fill in a missing bio from the application, never overwrite one.
    if (app.bio) {
      await prisma.artist.updateMany({
        where: { id: artist.id, bio: null },
        data: { bio: app.bio },
      });
    }
    artistId = artist.id;
  } else {
    const existing = await resolveArtist(app.artistName);
    if (existing)
      return NextResponse.json(
        {
          message: `"${existing.name}" is already in the catalogue. Link it instead of creating a duplicate.`,
          existingArtistId: existing.id,
        },
        { status: 409 },
      );
    const created = await prisma.artist.create({
      data: {
        name: app.artistName,
        bio: app.bio,
        website: app.links[0] ?? null,
        verified: true,
        ownerId: app.userId,
      },
    });
    artistId = created.id;
  }

  const updated = await prisma.artistApplication.update({
    where: { id },
    data: {
      status: "APPROVED",
      artistId,
      reviewNote: note,
      reviewedAt: new Date(),
      reviewedById: reviewerId,
    },
  });
  return NextResponse.json({ application: updated, artistId });
}
