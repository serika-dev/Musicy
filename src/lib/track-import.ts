/**
 * Server-side import of one audio file into the library: read its tags,
 * resolve (or create) its artists and album, store the audio, create the
 * Track row and give the album a cover.
 *
 * Shared by the admin album uploader (/api/admin/upload/album) and the admin
 * MCP server (/api/mcp), so both behave like the bulk-import script: artists
 * are matched case-insensitively and through altNames (花譜 → KAF) instead of
 * stopping on a name conflict, and a track that already exists is skipped.
 */
import { Prisma } from "@prisma/client";
import * as musicMetadata from "music-metadata";
import { prisma } from "@/lib/db";
import { setAlbumTags, setTrackTags } from "@/lib/genres";
import {
  generateAudioFileKey,
  uploadFileToB2,
  uploadLargeFileToB2,
} from "@/lib/r2-client";

export const AUDIO_MIME: Record<string, string> = {
  flac: "audio/flac",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  m4a: "audio/mp4",
  alac: "audio/mp4",
  aac: "audio/aac",
  ogg: "audio/ogg",
  opus: "audio/opus",
};

export const IMAGE_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

export const ALBUM_TYPES = [
  "ALBUM",
  "EP",
  "SINGLE",
  "COMPILATION",
  "MIXTAPE",
] as const;
export type AlbumTypeName = (typeof ALBUM_TYPES)[number];

export function fileExtension(filename: string): string {
  const m = filename.toLowerCase().match(/\.([a-z0-9]+)$/);
  return m ? m[1] : "";
}

export function audioMimeFor(filename: string): string | null {
  return AUDIO_MIME[fileExtension(filename)] ?? null;
}

export function imageMimeFor(filename: string): string | null {
  return IMAGE_MIME[fileExtension(filename)] ?? null;
}

/** "01 - Song.flac" / "1-03. Song.flac" → "Song" */
export function titleFromFilename(filename: string): string {
  const base = filename.replace(/^.*[\\/]/, "").replace(/\.[^.]+$/, "");
  const stripped = base
    .replace(/^\d{1,2}-\d{1,3}\s*[-.]\s*/, "")
    .replace(/^\d{1,3}\s*[-.]\s*/, "")
    .trim();
  return stripped || base;
}

/** "01 - Song.flac" → 1, "2-03 Song.flac" → 3 */
export function trackNumberFromFilename(filename: string): number | null {
  const base = filename.replace(/^.*[\\/]/, "");
  const m = base.match(/^(?:\d{1,2}-)?(\d{1,3})(?:\s*[-.]|\s)/);
  return m ? Number.parseInt(m[1], 10) : null;
}

export interface ExtractedMetadata {
  title: string;
  artist: string;
  featuredArtists: string[];
  albumArtist: string;
  album?: string;
  trackNumber?: number;
  discNumber?: number;
  year?: number;
  genre?: string;
  duration: number;
  bitrate?: number;
  sampleRate?: number;
  format: string;
}

export async function extractAudioMetadata(
  buffer: Buffer,
  filename: string,
  mime: string,
): Promise<{
  metadata: ExtractedMetadata;
  picture: { data: Buffer; mime: string } | null;
}> {
  const parsed = await musicMetadata.parseBuffer(buffer, {
    mimeType: mime,
    size: buffer.length,
    path: filename,
  });
  const c = parsed.common;
  const rawArtistStr = c.artist || "";
  const rawArtists =
    c.artists && c.artists.length > 0
      ? c.artists
      : rawArtistStr
          .split(/, | & | feat\. | ft\. | featuring /i)
          .map((a) => a.trim())
          .filter(Boolean);
  const primary = rawArtists[0] || "Unknown Artist";
  const albumArtist =
    c.albumartist || (c.compilation ? "Various Artists" : primary);
  const pic = c.picture?.[0];

  return {
    metadata: {
      title: c.title?.trim() || titleFromFilename(filename),
      artist: primary,
      featuredArtists: rawArtists.slice(1),
      albumArtist,
      album: c.album?.trim() || undefined,
      trackNumber:
        c.track?.no ?? trackNumberFromFilename(filename) ?? undefined,
      discNumber: c.disk?.no ?? undefined,
      year: c.year ?? undefined,
      genre: c.genre?.[0] ?? undefined,
      duration: Math.round(parsed.format.duration || 0),
      bitrate: parsed.format.bitrate
        ? Math.round(parsed.format.bitrate)
        : undefined,
      sampleRate: parsed.format.sampleRate ?? undefined,
      format:
        parsed.format.codec?.toUpperCase() ||
        fileExtension(filename).toUpperCase() ||
        "FLAC",
    },
    picture: pic
      ? { data: Buffer.from(pic.data), mime: pic.format || "image/jpeg" }
      : null,
  };
}

function isUniqueViolation(e: unknown): boolean {
  return (
    e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002"
  );
}

/**
 * Find an artist by exact name, case-insensitive name, or an alternate name.
 * Mirrors scripts/bulk-import-library.mjs so web/MCP imports don't fork
 * duplicates such as "花譜" next to the existing "KAF".
 */
export async function resolveArtist(name: string) {
  const trimmed = name.trim();
  if (!trimmed) return null;
  const exact = await prisma.artist.findFirst({ where: { name: trimmed } });
  if (exact) return exact;
  const ci = await prisma.artist.findFirst({
    where: { name: { equals: trimmed, mode: "insensitive" } },
  });
  if (ci) return ci;
  const byAlt = await prisma.artist.findFirst({
    where: { altNames: { has: trimmed } },
  });
  if (byAlt) return byAlt;
  const lc = trimmed.toLowerCase();
  const candidates = await prisma.artist.findMany({
    where: { altNames: { isEmpty: false } },
  });
  return (
    candidates.find((c) => c.altNames.some((a) => a.toLowerCase() === lc)) ??
    null
  );
}

export async function findOrCreateArtist(name: string) {
  const trimmed = name.trim() || "Unknown Artist";
  const existing = await resolveArtist(trimmed);
  if (existing) return { artist: existing, created: false };
  try {
    const artist = await prisma.artist.create({
      data: { name: trimmed, verified: false },
    });
    return { artist, created: true };
  } catch (e) {
    // Another track of the same album created it a moment ago.
    if (isUniqueViolation(e)) {
      const again = await resolveArtist(trimmed);
      if (again) return { artist: again, created: false };
    }
    throw e;
  }
}

function releaseDateFromYear(year?: number | string | null): Date | null {
  const y = year ? Number.parseInt(String(year), 10) : Number.NaN;
  return Number.isFinite(y) && y > 1900 && y < 2100 ? new Date(y, 0, 1) : null;
}

export async function findOrCreateAlbum(opts: {
  title: string;
  artistId: string;
  year?: number | string | null;
  genre?: string | null;
  isPublic: boolean;
  albumType?: AlbumTypeName;
}) {
  const title = opts.title.trim();
  const find = () =>
    prisma.album.findFirst({
      where: {
        artistId: opts.artistId,
        title: { equals: title, mode: "insensitive" },
      },
      orderBy: { createdAt: "asc" },
    });
  const existing = await find();
  if (existing) return { album: existing, created: false };
  try {
    const album = await prisma.album.create({
      data: {
        title,
        artistId: opts.artistId,
        releaseDate: releaseDateFromYear(opts.year),
        genre: opts.genre || null,
        albumType: opts.albumType ?? "ALBUM",
        isPublic: opts.isPublic,
      },
    });
    if (opts.genre) await setAlbumTags(prisma, album.id, opts.genre);
    return { album, created: true };
  } catch (e) {
    if (isUniqueViolation(e)) {
      const again = await find();
      if (again) return { album: again, created: false };
    }
    throw e;
  }
}

/** Upload a buffer to B2, using multipart for anything over 20MB. */
export async function storeBuffer(
  key: string,
  body: Buffer,
  contentType: string,
): Promise<string> {
  const sizeMB = body.length / 1024 / 1024;
  return sizeMB > 20
    ? uploadLargeFileToB2(key, body, contentType, sizeMB)
    : uploadFileToB2(key, body, contentType);
}

function coverKey(albumId: string, mime: string): string {
  const ext = mime.includes("png")
    ? "png"
    : mime.includes("webp")
      ? "webp"
      : "jpg";
  return `covers/albums/${albumId}_${Date.now()}.${ext}`;
}

/** Give an album a cover if it doesn't have one yet. Returns the cover URL. */
export async function ensureAlbumCover(
  album: { id: string; coverImageUrl: string | null },
  image: { data: Buffer; mime: string } | null | undefined,
  opts: { replace?: boolean } = {},
): Promise<string | null> {
  if (!image) return album.coverImageUrl;
  if (album.coverImageUrl && !opts.replace) return album.coverImageUrl;
  const url = await uploadFileToB2(
    coverKey(album.id, image.mime),
    image.data,
    image.mime,
  );
  await prisma.album.update({
    where: { id: album.id },
    data: { coverImageUrl: url },
  });
  album.coverImageUrl = url;
  return url;
}

export interface ImportTrackOptions {
  /** Audio bytes (used for tag parsing, and for storage unless `store` is given). */
  buffer: Buffer;
  filename: string;
  /** Overrides — album-level values apply to every track of an album upload. */
  title?: string;
  artistName?: string;
  albumTitle?: string;
  albumArtistName?: string;
  /** Put the track straight into this album (skips album lookup). */
  albumId?: string;
  trackNumber?: number;
  year?: number;
  genre?: string;
  isPublic?: boolean;
  albumType?: AlbumTypeName;
  /** Cover to use when the album has none (falls back to embedded art). */
  cover?: { data: Buffer; mime: string } | null;
  /**
   * Artist Studio uploads: the track and its album belong to this artist
   * whatever the tags say, the album must be theirs, and featured artists are
   * only linked if they already exist (never created).
   */
  lockArtistId?: string;
  /**
   * Put the audio at `finalKey` and return its URL. Defaults to uploading
   * `buffer`; the MCP server copies an already-uploaded staging object instead.
   */
  store?: (finalKey: string, contentType: string) => Promise<string>;
}

export type ImportTrackResult =
  | {
      status: "created";
      trackId: string;
      title: string;
      artist: { id: string; name: string };
      album: { id: string; title: string; coverImageUrl: string | null } | null;
      trackNumber: number | null;
      duration: number;
      format: string;
    }
  | {
      status: "duplicate";
      trackId: string;
      title: string;
      artist: { id: string; name: string };
    };

export async function importTrack(
  opts: ImportTrackOptions,
): Promise<ImportTrackResult> {
  const mime = audioMimeFor(opts.filename);
  if (!mime) {
    throw new Error(
      `Unsupported audio type: ${opts.filename} (use ${Object.keys(AUDIO_MIME).join(", ")})`,
    );
  }

  const { metadata, picture } = await extractAudioMetadata(
    opts.buffer,
    opts.filename,
    mime,
  );

  const title = opts.title?.trim() || metadata.title;
  const artistName = opts.artistName?.trim() || metadata.artist;
  const albumArtistName =
    opts.albumArtistName?.trim() ||
    (opts.artistName?.trim() ? opts.artistName.trim() : metadata.albumArtist) ||
    artistName;
  const albumTitle = opts.albumTitle?.trim() || metadata.album;
  const year = opts.year ?? metadata.year;
  const genre = opts.genre?.trim() || metadata.genre;
  const isPublic = opts.isPublic ?? true;
  // Disc 2 track 3 sorts as 203 so multi-disc albums keep their order.
  const baseTrackNo = opts.trackNumber ?? metadata.trackNumber ?? null;
  const trackNumber =
    baseTrackNo != null &&
    opts.trackNumber == null &&
    (metadata.discNumber ?? 1) > 1
      ? (metadata.discNumber as number) * 100 + baseTrackNo
      : baseTrackNo;

  const artist = opts.lockArtistId
    ? await prisma.artist.findUniqueOrThrow({ where: { id: opts.lockArtistId } })
    : (await findOrCreateArtist(artistName)).artist;

  const duplicate = await prisma.track.findFirst({
    where: { title, artistId: artist.id },
    select: { id: true },
  });
  if (duplicate) {
    return {
      status: "duplicate",
      trackId: duplicate.id,
      title,
      artist: { id: artist.id, name: artist.name },
    };
  }

  const featured = [];
  for (const name of metadata.featuredArtists) {
    if (name.toLowerCase() === artist.name.toLowerCase()) continue;
    const feat = opts.lockArtistId
      ? await resolveArtist(name)
      : (await findOrCreateArtist(name)).artist;
    if (feat && feat.id !== artist.id) featured.push(feat);
  }

  let album: {
    id: string;
    title: string;
    coverImageUrl: string | null;
  } | null = null;
  if (opts.albumId) {
    album = await prisma.album.findFirst({
      where: {
        id: opts.albumId,
        ...(opts.lockArtistId ? { artistId: opts.lockArtistId } : {}),
      },
      select: { id: true, title: true, coverImageUrl: true },
    });
    if (!album) throw new Error(`Album ${opts.albumId} not found`);
  } else if (albumTitle) {
    const albumArtist =
      opts.lockArtistId ||
      albumArtistName.toLowerCase() === artist.name.toLowerCase()
        ? artist
        : (await findOrCreateArtist(albumArtistName)).artist;
    album = (
      await findOrCreateAlbum({
        title: albumTitle,
        artistId: albumArtist.id,
        year,
        genre,
        isPublic,
        albumType: opts.albumType,
      })
    ).album;
  }
  if (album && featured.length > 0) {
    await prisma.album.update({
      where: { id: album.id },
      data: {
        featuredArtists: { connect: featured.map((f) => ({ id: f.id })) },
      },
    });
  }
  if (album) {
    try {
      await ensureAlbumCover(album, opts.cover ?? picture);
    } catch (e) {
      console.error("[track-import] cover upload failed:", e);
    }
  }

  const track = await prisma.track.create({
    data: {
      title,
      duration: metadata.duration,
      filePath: "temp-uploading",
      fileSize: BigInt(opts.buffer.length),
      bitRate: metadata.bitrate ?? null,
      sampleRate: metadata.sampleRate ?? null,
      format: metadata.format,
      trackNumber,
      year: year ? Number.parseInt(String(year), 10) || null : null,
      genre: genre || null,
      isPublic,
      artistId: artist.id,
      albumId: album?.id ?? null,
      renditionStatus: "pending",
      featuredArtists:
        featured.length > 0
          ? { connect: featured.map((f) => ({ id: f.id })) }
          : undefined,
    },
  });

  try {
    const key = generateAudioFileKey(
      artist.id,
      track.id,
      fileExtension(opts.filename) || "flac",
    );
    const url = opts.store
      ? await opts.store(key, mime)
      : await storeBuffer(key, opts.buffer, mime);
    await prisma.track.update({
      where: { id: track.id },
      data: { filePath: url },
    });
  } catch (e) {
    await prisma.track.delete({ where: { id: track.id } }).catch(() => {});
    throw e;
  }
  if (genre) await setTrackTags(prisma, track.id, genre);

  return {
    status: "created",
    trackId: track.id,
    title,
    artist: { id: artist.id, name: artist.name },
    album,
    trackNumber,
    duration: metadata.duration,
    format: metadata.format,
  };
}

/** Admin check shared by the album upload route and the MCP server. */
export async function isAdminUser(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true },
  });
  return user?.role === "ADMIN";
}
