/**
 * Musicy admin MCP server (Streamable HTTP, stateless, MCP 2025-11-25).
 *
 * MCP has no file-upload primitive, so local files reach the library in two
 * hops: `create_upload_urls` hands out presigned B2 PUT URLs (plus ready-made
 * curl commands) for files on the admin's machine; once those are uploaded,
 * `import_uploads` reads the tags, matches artists/albums and files the
 * tracks, exactly like the web album uploader. Audio never passes through the
 * Next.js server on the way up, so there's no request body cap.
 */
import { randomBytes, randomUUID } from "node:crypto";
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { after } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { setAlbumTags } from "@/lib/genres";
import { B2_BUCKET, b2Client, getPublicUrl } from "@/lib/r2-client";
import { ensureRenditions } from "@/lib/rendition-service";
import {
  ALBUM_TYPES,
  audioMimeFor,
  ensureAlbumCover,
  fileExtension,
  type ImportTrackResult,
  imageMimeFor,
  importTrack,
} from "@/lib/track-import";

export const MCP_KEY_PREFIX = "musicy_mcp_";

export function generateMcpKey(): string {
  return MCP_KEY_PREFIX + randomBytes(32).toString("base64url");
}

export interface McpAdmin {
  id: string;
  email: string;
  username: string | null;
  displayName: string | null;
  keyName: string;
}

/**
 * Resolve `Authorization: Bearer musicy_mcp_…` to an admin. Only keys minted
 * for MCP (by the admin panel) count — an admin's ordinary developer API key
 * does not grant admin access here.
 */
export async function authenticateMcpRequest(
  request: Request,
): Promise<McpAdmin | null> {
  const header = request.headers.get("authorization") ?? "";
  const m = header.match(/^Bearer\s+(\S+)$/i);
  if (!m || !m[1].startsWith(MCP_KEY_PREFIX)) return null;
  const apiKey = await prisma.apiKey.findUnique({
    where: { key: m[1] },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          username: true,
          displayName: true,
          role: true,
        },
      },
    },
  });
  if (!apiKey || apiKey.user.role !== "ADMIN") return null;
  prisma.apiKey
    .update({ where: { id: apiKey.id }, data: { lastUsed: new Date() } })
    .catch(() => {});
  const { role: _role, ...user } = apiKey.user;
  return { ...user, keyName: apiKey.name };
}

const MAX_AUDIO_BYTES = 2 * 1024 * 1024 * 1024; // 2GB
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;

function stagingPrefix(userId: string) {
  return `uploads/mcp/${userId}/`;
}

/** The original filename rides along in the key so title fallback still works. */
function stagingKeyFor(userId: string, filename: string): string {
  const base = filename.replace(/^.*[\\/]/, "");
  const ext = fileExtension(base);
  const name = Buffer.from(base.slice(0, 180)).toString("base64url");
  return `${stagingPrefix(userId)}${randomUUID()}/${name}.${ext}`;
}

function filenameFromStagingKey(key: string): string {
  const last = key.split("/").pop() ?? "";
  const dot = last.lastIndexOf(".");
  try {
    return (
      Buffer.from(last.slice(0, dot), "base64url").toString("utf8") || last
    );
  } catch {
    return last;
  }
}

function assertOwnStagingKey(userId: string, key: string) {
  if (!key.startsWith(stagingPrefix(userId)) || key.includes("..")) {
    throw new Error(
      `${key} is not one of your upload staging keys (get one from create_upload_urls)`,
    );
  }
}

async function readObject(key: string, maxBytes: number): Promise<Buffer> {
  const head = await b2Client
    .send(new HeadObjectCommand({ Bucket: B2_BUCKET, Key: key }))
    .catch(() => null);
  if (!head)
    throw new Error(`Nothing uploaded at ${key} yet — did the PUT succeed?`);
  if ((head.ContentLength ?? 0) > maxBytes)
    throw new Error(`${key} is too large`);
  const obj = await b2Client.send(
    new GetObjectCommand({ Bucket: B2_BUCKET, Key: key }),
  );
  if (!obj.Body) throw new Error(`Empty object at ${key}`);
  return Buffer.from(await obj.Body.transformToByteArray());
}

async function deleteObject(key: string) {
  await b2Client
    .send(new DeleteObjectCommand({ Bucket: B2_BUCKET, Key: key }))
    .catch(() => {});
}

function json(data: unknown): CallToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
    structuredContent: data as Record<string, unknown>,
  };
}

function fail(message: string): CallToolResult {
  return { content: [{ type: "text", text: message }], isError: true };
}

function shellQuote(s: string): string {
  return `'${s.replace(/'/g, `'\\''`)}'`;
}

const INSTRUCTIONS = `Musicy admin tools for adding music to the library.

Uploading local files (album or single tracks):
1. create_upload_urls with the local paths of the audio files (and optionally a cover image). It returns a stagingKey and a ready-to-run curl command per file.
2. Run the curl commands (they PUT the files straight to storage; running several in parallel is fine).
3. import_uploads with the audio stagingKeys, the album fields you know (leave out what the tags already say), and coverStagingKey if you uploaded a cover. Send at most ~10 tracks per call; call again for the rest.
4. get_album to check the result. Renditions (streaming qualities) are generated in the background; renditionStatus goes pending → ready.

Artists are matched to existing ones case-insensitively and through alternate names; tracks already in the library (same title + artist) are reported as duplicates and skipped. Use search_library first if unsure whether an album already exists, and pass albumId to add tracks to an existing album.`;

export function createAdminMcpServer(admin: McpAdmin): McpServer {
  const server = new McpServer(
    { name: "musicy-admin", title: "Musicy Admin", version: "1.0.0" },
    { instructions: INSTRUCTIONS },
  );

  server.registerTool(
    "whoami",
    {
      title: "Who am I",
      description: "Show the admin account and key this connection is using.",
      annotations: { readOnlyHint: true },
    },
    async () =>
      json({
        id: admin.id,
        email: admin.email,
        username: admin.username,
        displayName: admin.displayName,
        key: admin.keyName,
        role: "ADMIN",
      }),
  );

  server.registerTool(
    "search_library",
    {
      title: "Search library",
      description:
        "Search artists (including alternate names), albums and tracks by name. Use it to check what already exists before uploading.",
      inputSchema: {
        query: z.string().min(1).describe("Text to search for"),
        limit: z
          .number()
          .int()
          .min(1)
          .max(50)
          .optional()
          .describe("Max results per kind (default 10)"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ query, limit = 10 }) => {
      const q = query.trim();
      const [artists, albums, tracks] = await Promise.all([
        prisma.artist.findMany({
          where: {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { altNames: { has: q } },
            ],
          },
          take: limit,
          select: {
            id: true,
            name: true,
            altNames: true,
            verified: true,
            _count: { select: { albums: true, tracks: true } },
          },
        }),
        prisma.album.findMany({
          where: { title: { contains: q, mode: "insensitive" } },
          take: limit,
          select: {
            id: true,
            title: true,
            albumType: true,
            releaseDate: true,
            coverImageUrl: true,
            artist: { select: { id: true, name: true } },
            _count: { select: { tracks: true } },
          },
        }),
        prisma.track.findMany({
          where: { title: { contains: q, mode: "insensitive" } },
          take: limit,
          select: {
            id: true,
            title: true,
            artist: { select: { id: true, name: true } },
            album: { select: { id: true, title: true } },
          },
        }),
      ]);
      return json({ artists, albums, tracks });
    },
  );

  server.registerTool(
    "get_album",
    {
      title: "Get album",
      description:
        "Album details with its tracks, in order, and each track's rendition status.",
      inputSchema: { albumId: z.string().min(1) },
      annotations: { readOnlyHint: true },
    },
    async ({ albumId }) => {
      const album = await prisma.album.findUnique({
        where: { id: albumId },
        select: {
          id: true,
          title: true,
          albumType: true,
          releaseDate: true,
          genre: true,
          isPublic: true,
          coverImageUrl: true,
          artist: { select: { id: true, name: true } },
          tracks: {
            orderBy: [{ trackNumber: "asc" }, { title: "asc" }],
            select: {
              id: true,
              title: true,
              trackNumber: true,
              duration: true,
              format: true,
              renditionStatus: true,
              artist: { select: { name: true } },
            },
          },
        },
      });
      if (!album) return fail(`Album ${albumId} not found`);
      return json({ ...album, url: `/albums/${album.id}` });
    },
  );

  server.registerTool(
    "create_upload_urls",
    {
      title: "Create upload URLs",
      description:
        "Get presigned upload URLs for local audio files (flac, mp3, wav, m4a, alac, aac, ogg, opus) and cover images (jpg, png, webp). Returns a curl command per file that uploads it directly to storage; run those, then call import_uploads with the stagingKeys. URLs expire after `expiresInMinutes` (default 60).",
      inputSchema: {
        files: z
          .array(
            z.object({
              path: z
                .string()
                .min(1)
                .describe(
                  "Local path of the file (used for its name and the curl command)",
                ),
            }),
          )
          .min(1)
          .max(200),
        expiresInMinutes: z.number().int().min(5).max(720).optional(),
      },
    },
    async ({ files, expiresInMinutes = 60 }) => {
      const results = [];
      for (const f of files) {
        const name = f.path.replace(/^.*[\\/]/, "");
        const mime = audioMimeFor(name) ?? imageMimeFor(name);
        if (!mime) {
          results.push({ path: f.path, error: "Unsupported file type" });
          continue;
        }
        const key = stagingKeyFor(admin.id, name);
        const url = await getSignedUrl(
          b2Client,
          new PutObjectCommand({
            Bucket: B2_BUCKET,
            Key: key,
            ContentType: mime,
          }),
          { expiresIn: expiresInMinutes * 60 },
        );
        results.push({
          path: f.path,
          kind: mime.startsWith("image/") ? "image" : "audio",
          stagingKey: key,
          contentType: mime,
          uploadUrl: url,
          curl: `curl -sS --fail -X PUT -H ${shellQuote(`Content-Type: ${mime}`)} --upload-file ${shellQuote(f.path)} ${shellQuote(url)}`,
        });
      }
      return json({
        expiresInMinutes,
        files: results,
        next: "Run each curl command, then call import_uploads with the audio stagingKeys (and coverStagingKey for the image).",
      });
    },
  );

  server.registerTool(
    "import_uploads",
    {
      title: "Import uploaded tracks",
      description:
        "Turn uploaded files (from create_upload_urls) into library tracks. Tags are read from each file; the album fields here override the tags for every track. Artists are matched automatically; existing tracks are skipped as duplicates. Staging files are removed once imported. Send at most ~10 tracks per call.",
      inputSchema: {
        tracks: z
          .array(
            z.object({
              stagingKey: z.string().min(1),
              title: z
                .string()
                .optional()
                .describe("Override the tagged title"),
              artistName: z
                .string()
                .optional()
                .describe("Override the tagged track artist"),
              trackNumber: z.number().int().min(0).optional(),
            }),
          )
          .min(1)
          .max(25),
        album: z
          .object({
            albumId: z
              .string()
              .optional()
              .describe(
                "Add to this existing album instead of matching by title",
              ),
            title: z.string().optional(),
            artistName: z.string().optional().describe("Album artist"),
            year: z.number().int().min(1900).max(2100).optional(),
            genre: z
              .string()
              .optional()
              .describe('One or more genres, e.g. "J-Pop, Rock"'),
            albumType: z.enum(ALBUM_TYPES).optional(),
            isPublic: z.boolean().optional(),
          })
          .optional(),
        coverStagingKey: z
          .string()
          .optional()
          .describe("Uploaded cover image; otherwise embedded art is used"),
      },
    },
    async ({ tracks, album = {}, coverStagingKey }) => {
      try {
        for (const t of tracks) assertOwnStagingKey(admin.id, t.stagingKey);
        if (coverStagingKey) assertOwnStagingKey(admin.id, coverStagingKey);
      } catch (e) {
        return fail((e as Error).message);
      }

      let cover: { data: Buffer; mime: string } | null = null;
      if (coverStagingKey) {
        const mime = imageMimeFor(filenameFromStagingKey(coverStagingKey));
        if (!mime) return fail("coverStagingKey is not an image");
        try {
          cover = {
            data: await readObject(coverStagingKey, MAX_IMAGE_BYTES),
            mime,
          };
        } catch (e) {
          return fail((e as Error).message);
        }
      }

      type Row = { stagingKey: string; filename: string } & (
        | ImportTrackResult
        | { status: "failed"; error: string }
      );
      const rows: Row[] = new Array(tracks.length);

      const run = async (i: number) => {
        const t = tracks[i];
        const filename = filenameFromStagingKey(t.stagingKey);
        try {
          if (!audioMimeFor(filename)) throw new Error("Not an audio file");
          const buffer = await readObject(t.stagingKey, MAX_AUDIO_BYTES);
          const result = await importTrack({
            buffer,
            filename,
            title: t.title,
            artistName: t.artistName,
            trackNumber: t.trackNumber,
            albumId: album.albumId,
            albumTitle: album.title,
            albumArtistName: album.artistName,
            year: album.year,
            genre: album.genre,
            albumType: album.albumType,
            isPublic: album.isPublic,
            cover,
            // Server-side copy: the bytes are already in the bucket.
            store: async (finalKey) => {
              await b2Client.send(
                new CopyObjectCommand({
                  Bucket: B2_BUCKET,
                  Key: finalKey,
                  CopySource: `${B2_BUCKET}/${t.stagingKey.split("/").map(encodeURIComponent).join("/")}`,
                }),
              );
              return getPublicUrl(finalKey);
            },
          });
          await deleteObject(t.stagingKey);
          if (result.status === "created") {
            after(() =>
              ensureRenditions(result.trackId).catch((e) =>
                console.error("[mcp] rendition generation failed:", e),
              ),
            );
          }
          rows[i] = { stagingKey: t.stagingKey, filename, ...result };
        } catch (e) {
          rows[i] = {
            stagingKey: t.stagingKey,
            filename,
            status: "failed",
            error: e instanceof Error ? e.message : String(e),
          };
        }
      };

      // First track alone so the album/artist exist before the rest run.
      await run(0);
      let next = 1;
      await Promise.all(
        Array.from({ length: Math.min(3, tracks.length - 1) }, async () => {
          while (next < tracks.length) await run(next++);
        }),
      );

      const created = rows.filter((r) => r.status === "created");
      if (coverStagingKey && created.length > 0)
        await deleteObject(coverStagingKey);
      const albums = [
        ...new Map(
          created.flatMap((r) =>
            r.status === "created" && r.album ? [[r.album.id, r.album]] : [],
          ),
        ).values(),
      ];
      return json({
        summary: {
          created: created.length,
          duplicates: rows.filter((r) => r.status === "duplicate").length,
          failed: rows.filter((r) => r.status === "failed").length,
        },
        albums,
        tracks: rows,
      });
    },
  );

  server.registerTool(
    "update_album",
    {
      title: "Update album",
      description:
        "Fix an album after import: title, year, genre, type, visibility, or replace its cover with an uploaded image.",
      inputSchema: {
        albumId: z.string().min(1),
        title: z.string().min(1).optional(),
        year: z.number().int().min(1900).max(2100).optional(),
        genre: z.string().optional(),
        albumType: z.enum(ALBUM_TYPES).optional(),
        isPublic: z.boolean().optional(),
        coverStagingKey: z.string().optional(),
      },
      annotations: { idempotentHint: true },
    },
    async ({
      albumId,
      title,
      year,
      genre,
      albumType,
      isPublic,
      coverStagingKey,
    }) => {
      const album = await prisma.album.findUnique({ where: { id: albumId } });
      if (!album) return fail(`Album ${albumId} not found`);
      await prisma.album.update({
        where: { id: albumId },
        data: {
          ...(title ? { title: title.trim() } : {}),
          ...(year ? { releaseDate: new Date(year, 0, 1) } : {}),
          ...(albumType ? { albumType } : {}),
          ...(isPublic !== undefined ? { isPublic } : {}),
        },
      });
      if (genre !== undefined) await setAlbumTags(prisma, albumId, genre);
      if (coverStagingKey) {
        try {
          assertOwnStagingKey(admin.id, coverStagingKey);
          const mime = imageMimeFor(filenameFromStagingKey(coverStagingKey));
          if (!mime) return fail("coverStagingKey is not an image");
          const data = await readObject(coverStagingKey, MAX_IMAGE_BYTES);
          await ensureAlbumCover(album, { data, mime }, { replace: true });
          await deleteObject(coverStagingKey);
        } catch (e) {
          return fail((e as Error).message);
        }
      }
      const updated = await prisma.album.findUnique({
        where: { id: albumId },
        select: {
          id: true,
          title: true,
          albumType: true,
          releaseDate: true,
          genre: true,
          isPublic: true,
          coverImageUrl: true,
        },
      });
      return json(updated);
    },
  );

  server.registerTool(
    "discard_uploads",
    {
      title: "Discard uploads",
      description: "Delete staged uploads you no longer want to import.",
      inputSchema: { stagingKeys: z.array(z.string().min(1)).min(1).max(200) },
      annotations: { destructiveHint: true, idempotentHint: true },
    },
    async ({ stagingKeys }) => {
      try {
        for (const k of stagingKeys) assertOwnStagingKey(admin.id, k);
      } catch (e) {
        return fail((e as Error).message);
      }
      await Promise.all(stagingKeys.map(deleteObject));
      return json({ deleted: stagingKeys.length });
    },
  );

  return server;
}
