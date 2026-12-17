import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { adminOnly } from "@/lib/podcast-admin-auth";
import { deletePodcast } from "@/lib/podcasts";

// PATCH /api/admin/podcasts/:id { isPublic } — show or hide a podcast
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = await adminOnly(request);
  if (denied) return denied;
  const { id } = await params;
  const body = (await request.json().catch(() => ({}))) as {
    isPublic?: unknown;
  };
  if (typeof body.isPublic !== "boolean")
    return NextResponse.json(
      { message: "isPublic must be true or false" },
      { status: 400 },
    );
  const podcast = await prisma.podcast
    .update({
      where: { id },
      data: { isPublic: body.isPublic },
      select: { id: true, isPublic: true },
    })
    .catch(() => null);
  if (!podcast)
    return NextResponse.json({ message: "Podcast not found" }, { status: 404 });
  return NextResponse.json(podcast);
}

// DELETE /api/admin/podcasts/:id — remove a podcast, its episodes and everyone's progress
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = await adminOnly(request);
  if (denied) return denied;
  const { id } = await params;
  if (!(await deletePodcast(id)))
    return NextResponse.json({ message: "Podcast not found" }, { status: 404 });
  return NextResponse.json({ deleted: true });
}
