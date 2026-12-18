import { after, type NextRequest, NextResponse } from "next/server";
import { canManageArtist } from "@/lib/artist-studio";
import { getAuthSession } from "@/lib/mobile-auth";
import { ensureRenditions } from "@/lib/rendition-service";
import {
  ALBUM_TYPES,
  type AlbumTypeName,
  audioMimeFor,
  importTrack,
} from "@/lib/track-import";

export const maxDuration = 300;
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_AUDIO_BYTES = 140 * 1024 * 1024; // under the 150mb proxy body cap
const MAX_COVER_BYTES = 15 * 1024 * 1024;

/**
 * POST /api/studio/artists/:id/upload (multipart, one track per request)
 * Artist Studio's release upload: same fields as the admin album uploader,
 * but every track and its release belong to this artist whatever the tags
 * say.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getAuthSession(request);
  if (!session?.user?.id)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const { id: artistId } = await params;
  if (!(await canManageArtist(session.user.id, artistId)))
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json(
      { message: "Expected multipart form data" },
      { status: 400 },
    );
  }

  const audio = form.get("audioFile");
  if (!(audio instanceof File))
    return NextResponse.json(
      { message: "audioFile is required" },
      { status: 400 },
    );
  if (!audioMimeFor(audio.name))
    return NextResponse.json(
      { message: `Unsupported audio file: ${audio.name}` },
      { status: 400 },
    );
  if (audio.size > MAX_AUDIO_BYTES)
    return NextResponse.json(
      { message: `${audio.name} is over 140MB` },
      { status: 413 },
    );

  const str = (k: string) => {
    const v = form.get(k);
    return typeof v === "string" && v.trim() ? v.trim() : undefined;
  };
  const yearStr = str("year");
  const albumTypeStr = str("albumType")?.toUpperCase();
  const albumType = ALBUM_TYPES.includes(albumTypeStr as AlbumTypeName)
    ? (albumTypeStr as AlbumTypeName)
    : undefined;

  let cover: { data: Buffer; mime: string } | null = null;
  const coverFile = form.get("coverImage");
  if (coverFile instanceof File && coverFile.size > 0) {
    if (
      !coverFile.type.startsWith("image/") ||
      coverFile.size > MAX_COVER_BYTES
    )
      return NextResponse.json(
        { message: "Cover must be an image under 15MB" },
        { status: 400 },
      );
    cover = {
      data: Buffer.from(await coverFile.arrayBuffer()),
      mime: coverFile.type,
    };
  }

  try {
    const result = await importTrack({
      buffer: Buffer.from(await audio.arrayBuffer()),
      filename: audio.name,
      albumTitle: str("albumTitle"),
      albumId: str("albumId"),
      year: yearStr ? Number.parseInt(yearStr, 10) || undefined : undefined,
      genre: str("genre"),
      isPublic: form.get("isPublic") !== "false",
      albumType,
      cover,
      lockArtistId: artistId,
    });
    if (result.status === "created") {
      after(() =>
        ensureRenditions(result.trackId).catch((e) =>
          console.error("[studio-upload] rendition generation failed:", e),
        ),
      );
    }
    return NextResponse.json(result);
  } catch (e) {
    console.error("[studio-upload] failed:", e);
    return NextResponse.json(
      { message: e instanceof Error ? e.message : "Upload failed" },
      { status: 500 },
    );
  }
}
