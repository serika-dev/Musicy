import { after, type NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { ensureRenditions } from "@/lib/rendition-service";
import {
  ALBUM_TYPES,
  type AlbumTypeName,
  audioMimeFor,
  importTrack,
  isAdminUser,
} from "@/lib/track-import";

export const maxDuration = 300;
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_AUDIO_BYTES = 140 * 1024 * 1024; // under the 150mb proxy body cap
const MAX_COVER_BYTES = 15 * 1024 * 1024;

/**
 * One track of an album upload. The admin album uploader sends each file of
 * the album as its own request with the same album-level fields, so a single
 * failure doesn't sink the whole album and each request stays well under the
 * body-size limit. Artists are matched automatically (no conflict prompt) and
 * tracks that already exist come back as `duplicate` instead of an error.
 */
export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }
  if (!(await isAdminUser(session.user.id))) {
    return NextResponse.json(
      { message: "Forbidden - Admin access required" },
      { status: 403 },
    );
  }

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
  if (!(audio instanceof File)) {
    return NextResponse.json(
      { message: "audioFile is required" },
      { status: 400 },
    );
  }
  if (!audioMimeFor(audio.name)) {
    return NextResponse.json(
      { message: `Unsupported audio file: ${audio.name}` },
      { status: 400 },
    );
  }
  if (audio.size > MAX_AUDIO_BYTES) {
    return NextResponse.json(
      {
        message: `${audio.name} is over 140MB — use the MCP server for very large files`,
      },
      { status: 413 },
    );
  }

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
    ) {
      return NextResponse.json(
        { message: "Cover must be an image under 15MB" },
        { status: 400 },
      );
    }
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
      albumArtistName: str("albumArtistName"),
      albumId: str("albumId"),
      year: yearStr ? Number.parseInt(yearStr, 10) || undefined : undefined,
      genre: str("genre"),
      isPublic: form.get("isPublic") !== "false",
      albumType,
      cover,
    });

    if (result.status === "created") {
      after(() =>
        ensureRenditions(result.trackId).catch((e) =>
          console.error("[upload-album] rendition generation failed:", e),
        ),
      );
    }
    return NextResponse.json(result);
  } catch (e) {
    console.error("[upload-album] import failed:", e);
    return NextResponse.json(
      { message: e instanceof Error ? e.message : "Import failed" },
      { status: 500 },
    );
  }
}
