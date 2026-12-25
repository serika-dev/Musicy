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
import { randomBytes } from "node:crypto";
import { CopyObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { after } from "next/server";
import { z } from "zod";
import { CREDITS_SELECT } from "@/lib/credits";
import { prisma } from "@/lib/db";
import { creditInputSchema, creditsOut } from "@/lib/mcp/credit-tools";
import { registerLibraryTools } from "@/lib/mcp/library-tools";
import { registerPodcastTools } from "@/lib/mcp/podcast-tools";
import {
  assertOwnStagingKey,
  deleteObject,
  fail,
  filenameFromStagingKey,
  json,
  MAX_AUDIO_BYTES,
  MAX_IMAGE_BYTES,
  type McpAdmin,
  readObject,
  shellQuote,
  stagingKeyFor,
} from "@/lib/mcp/shared";
import { B2_BUCKET, b2Client, getPublicUrl } from "@/lib/r2-client";
import { ensureRenditions } from "@/lib/rendition-service";
import {
  ALBUM_TYPES,
  audioMimeFor,
  type ImportTrackResult,
  imageMimeFor,
  importTrack,
} from "@/lib/track-import";

export const MCP_KEY_PREFIX = "musicy_mcp_";

export function generateMcpKey(): string {
  return MCP_KEY_PREFIX + randomBytes(32).toString("base64url");
}

export type { McpAdmin } from "@/lib/mcp/shared";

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

const INSTRUCTIONS = `Musicy admin tools: upload music, manage the whole library (tracks, albums, artists, genres, lyrics, audio) and podcasts.

Uploading local files (album or single tracks):
1. create_upload_urls with the local paths of the audio files (and optionally a cover image). It returns a stagingKey and a ready-to-run curl command per file.
2. Run the curl commands (they PUT the files straight to storage; running several in parallel is fine).
3. import_uploads with the audio stagingKeys, the album fields you know (leave out what the tags already say), and coverStagingKey if you uploaded a cover. Send at most ~10 tracks per call; call again for the rest.
4. get_album to check the result. Renditions (streaming qualities) are generated in the background; renditionStatus goes pending → ready. fetch_lyrics with the albumId adds lyrics.

Finding things: search_library (quick name search), list_tracks / list_albums (filters, e.g. missing: ["genre"]), get_track / get_album / get_artist, list_genres, library_overview (what needs attention), find_duplicates.

Editing: update_tracks edits any track field (title, artists, album, numbers, year, genres, visibility, artwork, lyrics) for up to 200 tracks at once — use applyToAll for bulk changes. update_album (optionally pushing genre/year/visibility to its tracks), reorder_album, create_album (also to group loose tracks), update_artist (alternate names, bio, images, collab members), rename_genre.

Artists are ordered credits: every track and album lists all its artists in order, each with a role (primary, featured, remixer, ...) and a join phrase (", ", " & ", " feat. "). Collabs are several primary artists — never create a combined "A & B" artist. Set them with update_tracks/update_album \`artists\` (order is kept exactly) or addArtists/removeArtists, and pass expectedUpdatedAt from a fresh read so a newer edit isn't overwritten. find_combined_artists lists existing "A & B" artists and aliases; split_artist turns one into its individual artists (dryRun first, apply only after the owner agrees).

Cleanup: merge (duplicate artists/albums/tracks; keeps plays, likes and playlist entries), replace_track_audio (better file, same track), regenerate_renditions, delete_tracks / delete_album / delete_artist (permanent; need confirm: true — check with the user first).

Sing mode (karaoke): get_instrumental shows what a track plays with the vocals off; set_instrumental links a library track, attaches an uploaded file, marks a track as an instrumental itself, or turns Sing off. Pairs the matcher wasn't sure about wait in list_instrumental_suggestions; answer them with review_instrumental_suggestions after listening or asking the owner. Songs with no official instrumental can have their vocals removed: vocal_removal shows and fills that queue.

Podcasts: search_podcast_directory finds a show's RSS feed, add_podcast imports it (episodes stream from the publisher), then list_podcasts, refresh_podcast, update_podcast (hide/show, new feed URL) and delete_podcast (permanent; confirm: true).

Images (covers, artist photos) can come from an uploaded stagingKey or an https URL. Artists are matched case-insensitively and through alternate names; new names create new artists, so check spelling with search_library first.`;

export function createAdminMcpServer(admin: McpAdmin): McpServer {
  const server = new McpServer(
    { name: "musicy-admin", title: "Musicy Admin", version: "2.2.0" },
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
          where: {
            OR: [
              { title: { contains: q, mode: "insensitive" } },
              { artistDisplay: { contains: q, mode: "insensitive" } },
            ],
          },
          take: limit,
          select: {
            id: true,
            title: true,
            albumType: true,
            releaseDate: true,
            coverImageUrl: true,
            artistDisplay: true,
            credits: CREDITS_SELECT,
            artist: { select: { id: true, name: true } },
            featuredArtists: { select: { id: true, name: true } },
            _count: { select: { tracks: true } },
          },
        }),
        prisma.track.findMany({
          where: {
            OR: [
              { title: { contains: q, mode: "insensitive" } },
              { artistDisplay: { contains: q, mode: "insensitive" } },
            ],
          },
          take: limit,
          select: {
            id: true,
            title: true,
            artistDisplay: true,
            credits: CREDITS_SELECT,
            artist: { select: { id: true, name: true } },
            featuredArtists: { select: { id: true, name: true } },
            album: { select: { id: true, title: true } },
          },
        }),
      ]);
      // Every credited artist in order, plus the display string.
      const withCredits = <
        T extends Parameters<typeof creditsOut>[0] & {
          credits: unknown;
          artistDisplay: unknown;
          featuredArtists: unknown;
        },
      >(
        r: T,
      ) => {
        const { credits: _c, artistDisplay: _d, featuredArtists: _f, ...rest } = r;
        return { ...rest, ...creditsOut(r) };
      };
      return json({
        artists,
        albums: albums.map(withCredits),
        tracks: tracks.map(withCredits),
      });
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
        "Turn uploaded files (from create_upload_urls) into library tracks. Tags are read from each file; the album fields here override the tags for every track. Artist tags become ordered credits: several ARTIST/ARTISTS fields, and strings split on ; / feat. ft. x & and commas (existing artist names like \"Earth, Wind & Fire\" stay whole), plus feat. in titles. `artists` per track or on the album overrides that exactly. Each result lists the resolved `credits` so you can check the split. Existing tracks are skipped as duplicates. Staging files are removed once imported. Send at most ~10 tracks per call.",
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
                .describe(
                  'Override the tagged track artist with one string, split like a tag ("A feat. B", "A, B & C")',
                ),
              artists: z
                .array(creditInputSchema)
                .min(1)
                .max(50)
                .optional()
                .describe(
                  "Override the tagged artists with exact ordered credits (collabs: several primary artists)",
                ),
              trackNumber: z.number().int().min(0).optional(),
              genre: z
                .string()
                .optional()
                .describe("Override the genre for this track only"),
              year: z.number().int().min(1000).max(2100).optional(),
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
            artistName: z
              .string()
              .optional()
              .describe('Album artist, split like a tag ("A & B")'),
            artists: z
              .array(creditInputSchema)
              .min(1)
              .max(50)
              .optional()
              .describe("Exact ordered album artist credits (for a new album)"),
            stripTitleFeaturing: z
              .boolean()
              .optional()
              .describe(
                '"Song (feat. X)": also save the title as "Song" (X is credited either way). Default false',
              ),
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
            artists: t.artists,
            trackNumber: t.trackNumber,
            albumId: album.albumId,
            albumTitle: album.title,
            albumArtistName: album.artistName,
            albumArtists: album.artists,
            stripTitleFeaturing: album.stripTitleFeaturing,
            year: t.year ?? album.year,
            genre: t.genre ?? album.genre,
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

  registerLibraryTools(server, admin);
  registerPodcastTools(server);

  return server;
}
