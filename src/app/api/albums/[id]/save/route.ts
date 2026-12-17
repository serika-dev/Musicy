import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthSession } from "@/lib/mobile-auth";

type Ctx = { params: Promise<{ id: string }> };

async function resolve(request: NextRequest, params: Ctx["params"]) {
  const session = await getAuthSession(request);
  if (!session?.user?.id) {
    return {
      error: NextResponse.json({ message: "Unauthorized" }, { status: 401 }),
    };
  }
  const { id } = await params;
  return { userId: session.user.id, albumId: id };
}

// GET /api/albums/:id/save — is this album in the user's library?
export async function GET(request: NextRequest, { params }: Ctx) {
  const r = await resolve(request, params);
  if ("error" in r) return r.error;
  const saved = await prisma.savedAlbum.findUnique({
    where: { userId_albumId: { userId: r.userId, albumId: r.albumId } },
    select: { id: true },
  });
  return NextResponse.json({ saved: !!saved });
}

// POST /api/albums/:id/save — save the album to Your Library
export async function POST(request: NextRequest, { params }: Ctx) {
  const r = await resolve(request, params);
  if ("error" in r) return r.error;
  const album = await prisma.album.findFirst({
    where: { id: r.albumId, isPublic: true },
    select: { id: true },
  });
  if (!album) {
    return NextResponse.json({ message: "Album not found" }, { status: 404 });
  }
  await prisma.savedAlbum.upsert({
    where: { userId_albumId: { userId: r.userId, albumId: r.albumId } },
    create: { userId: r.userId, albumId: r.albumId },
    update: {},
  });
  return NextResponse.json({ saved: true });
}

// DELETE /api/albums/:id/save — remove it from Your Library
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const r = await resolve(request, params);
  if ("error" in r) return r.error;
  await prisma.savedAlbum.deleteMany({
    where: { userId: r.userId, albumId: r.albumId },
  });
  return NextResponse.json({ saved: false });
}
