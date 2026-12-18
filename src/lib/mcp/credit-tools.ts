/**
 * Artist credits in the admin MCP server: the shared input/output shapes
 * used by update_tracks / update_album / get_* / list_*, and the split_artist
 * and find_combined_artists tools for cleaning up "A & B" artists.
 */
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  type ArtistCredit,
  CREDIT_ROLES,
  creditDisplay,
  creditsFromLegacy,
  looksCombined,
  splitArtistString,
} from "@/lib/artist-credits";
import { applyCreditOps, type Credit, type CreditOps, sameCredits, substituteCombined } from "@/lib/credit-patch";
import {
  forgetKnownArtistNames,
  getAlbumCredits,
  getTrackCredits,
  knownArtistNames,
  setAlbumCredits,
  setTrackCredits,
} from "@/lib/credits";
import { prisma } from "@/lib/db";
import { errorMessage, fail, json } from "@/lib/mcp/shared";
import { type CreditInput, resolveArtist, resolveCreditRefs } from "@/lib/track-import";

// ─── Shapes ──────────────────────────────────────────────────────────────────

const creditBase = z.object({
  artistId: z.string().optional().describe("An existing artist's id"),
  name: z
    .string()
    .optional()
    .describe("Artist name (matched case-insensitively and via alternate names; created if new)"),
  role: z
    .enum(CREDIT_ROLES)
    .optional()
    .describe('"primary" (default), "featured", "remixer", "producer", ...'),
  joinPhrase: z
    .string()
    .max(40)
    .optional()
    .describe('Text after this artist: ", ", " & ", " feat. ", " x " or "". Omit for the default'),
});
const hasRef = (v: { artistId?: string; name?: string }) => !!v.artistId || !!v.name?.trim();

export const creditInputSchema = creditBase.refine(hasRef, "Give artistId or name");

export const creditFields = {
  artists: z
    .array(creditInputSchema)
    .min(1)
    .max(50)
    .optional()
    .describe(
      "Every credited artist in order; replaces all credits. Order is kept exactly as sent. Collabs: several \"primary\" artists.",
    ),
  addArtists: z
    .array(
      creditBase
        .extend({
          position: z
            .number()
            .int()
            .min(0)
            .optional()
            .describe("0-based index to insert at (default: the end)"),
        })
        .refine(hasRef, "Give artistId or name"),
    )
    .optional()
    .describe("Add credits without touching the others"),
  removeArtists: z
    .array(
      z
        .object({
          artistId: z.string().optional(),
          name: z.string().optional(),
          role: z.enum(CREDIT_ROLES).optional().describe("Only this role (default: every role)"),
        })
        .refine(hasRef, "Give artistId or name"),
    )
    .optional()
    .describe("Remove these artists from the credits"),
  expectedUpdatedAt: z
    .string()
    .optional()
    .describe(
      "The updatedAt you read; if the row changed since, the edit fails with a conflict instead of overwriting newer changes",
    ),
};

export interface CreditPatch {
  artists?: z.infer<typeof creditInputSchema>[];
  addArtists?: (z.infer<typeof creditInputSchema> & { position?: number })[];
  removeArtists?: { artistId?: string; name?: string; role?: string }[];
  /** Legacy single-artist fields: set the lead, or replace the featured list. */
  leadArtistId?: string;
  leadArtistName?: string;
  featuredNames?: string[];
}

type CreditRow = {
  credits?: ArtistCredit[];
  artist?: { id: string; name: string } | null;
  featuredArtists?: { id: string; name: string }[];
  artistDisplay?: string | null;
};

/** Ordered credits + display string for tool output (old rows fall back). */
export function creditsOut(row: CreditRow) {
  const list =
    row.credits && row.credits.length > 0
      ? row.credits
      : creditsFromLegacy(row.artist ?? null, row.featuredArtists ?? []);
  const credits = list.map((c) => ({
    artistId: c.artist.id,
    name: c.artist.name,
    role: c.role,
    joinPhrase: c.joinPhrase,
  }));
  return {
    artistDisplay: row.artistDisplay || creditDisplay(credits),
    credits,
  };
}

const toCredit = (c: ArtistCredit): Credit => ({
  artistId: c.artist.id,
  name: c.artist.name,
  role: c.role,
  joinPhrase: c.joinPhrase,
});

const touches = (p: CreditPatch) =>
  !!(
    p.artists?.length ||
    p.addArtists?.length ||
    p.removeArtists?.length ||
    p.leadArtistId ||
    p.leadArtistName?.trim() ||
    p.featuredNames
  );

/**
 * The credit list after a patch, or null if it doesn't change anything.
 * New names create artists (like the rest of the admin tools).
 */
export async function nextCredits(
  current: ArtistCredit[],
  p: CreditPatch,
): Promise<Credit[] | null> {
  if (!touches(p)) return null;
  const ops: CreditOps = {};
  const toInput = (c: { artistId?: string; name?: string; role?: string; joinPhrase?: string }): CreditInput => ({
    artistId: c.artistId,
    name: c.name,
    role: c.role,
    joinPhrase: c.joinPhrase,
  });
  if (p.artists?.length) ops.replace = await resolveCreditRefs(p.artists.map(toInput), { create: true });
  if (p.leadArtistId || p.leadArtistName?.trim()) {
    const [lead] = await resolveCreditRefs(
      [{ artistId: p.leadArtistId, name: p.leadArtistName, role: "primary" }],
      { create: true },
    );
    if (lead) ops.lead = lead;
  }
  if (p.featuredNames)
    ops.featured = await resolveCreditRefs(
      p.featuredNames.filter((n) => n.trim()).map((name) => ({ name, role: "featured" })),
      { create: true },
    );
  if (p.removeArtists?.length) {
    ops.remove = [];
    for (const r of p.removeArtists) {
      const artistId =
        r.artistId ?? (r.name ? (await resolveArtist(r.name))?.id : undefined);
      if (artistId) ops.remove.push({ artistId, role: r.role });
    }
  }
  if (p.addArtists?.length) {
    const resolved = await resolveCreditRefs(p.addArtists.map(toInput), { create: true });
    ops.add = resolved.map((r) => ({
      ...r,
      position: p.addArtists?.find(
        (a) => a.artistId === r.artistId || a.name?.trim().toLowerCase() === r.name.toLowerCase(),
      )?.position,
    }));
  }
  const before = current.map(toCredit);
  const after = applyCreditOps(before, ops);
  if (after.length === 0) throw new Error("A track or album needs at least one artist");
  return sameCredits(before, after) ? null : after;
}

// ─── Tools ───────────────────────────────────────────────────────────────────

export function registerCreditTools(server: McpServer) {
  server.registerTool(
    "find_combined_artists",
    {
      title: "Find combined artists",
      description:
        'List artists, and artist alternate names, that look like several artists in one ("Powfu & beabadoobee", "A, B", "A x B", "A feat. B"), with how many tracks/albums credit them and a suggested split. For review only: nothing is changed. Fix one with split_artist (dryRun first).',
      inputSchema: {
        limit: z.number().int().min(1).max(500).optional(),
        includeAltNames: z.boolean().optional().describe("Also check alternate names (default true)"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ limit = 100, includeAltNames = true }) => {
      const artists = await prisma.artist.findMany({
        select: {
          id: true,
          name: true,
          altNames: true,
          isCollab: true,
          _count: {
            select: { tracks: true, albums: true, trackCredits: true, albumCredits: true, followers: true },
          },
        },
      });
      const byName = new Map<string, { id: string; name: string }>();
      for (const a of artists) {
        if (!looksCombined(a.name)) byName.set(a.name.toLowerCase(), { id: a.id, name: a.name });
        for (const alt of a.altNames)
          if (!looksCombined(alt) && !byName.has(alt.toLowerCase()))
            byName.set(alt.toLowerCase(), { id: a.id, name: a.name });
      }
      const suggest = (value: string) =>
        splitArtistString(value).map((p) => {
          const hit = byName.get(p.name.toLowerCase());
          return { name: p.name, role: p.role, existingArtist: hit ?? null };
        });
      const found = [];
      for (const a of artists) {
        if (looksCombined(a.name) && a.isCollab !== false) {
          found.push({
            artistId: a.id,
            artistName: a.name,
            kind: "name" as const,
            value: a.name,
            isCollab: a.isCollab,
            leadTracks: a._count.tracks,
            leadAlbums: a._count.albums,
            creditedTracks: a._count.trackCredits,
            creditedAlbums: a._count.albumCredits,
            followers: a._count.followers,
            suggestedSplit: suggest(a.name),
          });
        }
        if (includeAltNames)
          for (const alt of a.altNames)
            if (looksCombined(alt))
              found.push({
                artistId: a.id,
                artistName: a.name,
                kind: "altName" as const,
                value: alt,
                isCollab: a.isCollab,
                leadTracks: a._count.tracks,
                leadAlbums: a._count.albums,
                creditedTracks: a._count.trackCredits,
                creditedAlbums: a._count.albumCredits,
                followers: a._count.followers,
                suggestedSplit: suggest(alt),
                note: "Imports matching this alias were credited to this artist only; the other artists were dropped. Remove the alias with update_artist and add the missing artist to those tracks.",
              });
      }
      found.sort((x, y) => y.leadTracks + y.creditedTracks - (x.leadTracks + x.creditedTracks));
      return json({ total: found.length, results: found.slice(0, limit) });
    },
  );

  server.registerTool(
    "split_artist",
    {
      title: "Split a combined artist",
      description:
        'Turn a combined artist ("Powfu & beabadoobee") into its individual artists: every track and album crediting it credits the individual artists instead (in its place, same role), its followers follow each of them, and the combined artist is deleted. Its alternate names are dropped (they were for the combination). dryRun (the default) returns the exact plan without changing anything; run again with dryRun: false to apply.',
      inputSchema: {
        artistId: z.string().optional(),
        artistName: z.string().optional().describe("Exact name of the combined artist"),
        into: z
          .array(creditBase.pick({ artistId: true, name: true, joinPhrase: true }).refine(hasRef, "Give artistId or name"))
          .min(2)
          .optional()
          .describe(
            "The individual artists, in order (default: split from the name). joinPhrase is the text after each one",
          ),
        dryRun: z.boolean().optional().describe("Default true: only report the plan"),
        deleteCombined: z
          .boolean()
          .optional()
          .describe("Delete the combined artist afterwards (default true; kept if anything still needs it)"),
        moveFollowers: z.boolean().optional().describe("Followers follow each artist (default true)"),
      },
      annotations: { destructiveHint: true },
    },
    async (a) => {
      try {
        const combined = a.artistId
          ? await prisma.artist.findUnique({ where: { id: a.artistId } })
          : a.artistName
            ? await prisma.artist.findFirst({
                where: { name: { equals: a.artistName.trim(), mode: "insensitive" } },
              })
            : null;
        if (!combined) return fail("Combined artist not found (give artistId or its exact artistName)");
        const dryRun = a.dryRun !== false;

        // ---- The pieces
        const known = await knownArtistNames();
        const self = combined.name.toLowerCase();
        const rawPieces: { artistId?: string; name?: string; joinPhrase?: string; role?: string }[] =
          a.into ??
          splitArtistString(combined.name, {
            isKnown: (n) => n.toLowerCase() !== self && known.has(n.toLowerCase()),
          }).map((p) => ({ name: p.name, joinPhrase: p.joinPhrase, role: p.role }));
        if (rawPieces.length < 2)
          return fail(`"${combined.name}" doesn't split into several artists; pass them in \`into\``);
        const pieces: {
          artistId: string | null;
          name: string;
          joinPhrase: string;
          role?: string;
          create: boolean;
        }[] = [];
        for (const [i, p] of rawPieces.entries()) {
          const found = p.artistId
            ? await prisma.artist.findUnique({ where: { id: p.artistId }, select: { id: true, name: true } })
            : await resolveArtist(p.name ?? "");
          if (p.artistId && !found) return fail(`Artist ${p.artistId} not found`);
          if (found?.id === combined.id)
            return fail(`"${p.name}" resolves to the combined artist itself; pass its pieces by artistId`);
          pieces.push({
            artistId: found?.id ?? null,
            name: found?.name ?? (p.name ?? "").trim(),
            joinPhrase:
              p.joinPhrase ??
              (i === rawPieces.length - 1 ? "" : i === rawPieces.length - 2 ? " & " : ", "),
            role: p.role,
            create: !found,
          });
        }
        const placeholder = (p: (typeof pieces)[number]) => p.artistId ?? `new:${p.name}`;
        const pieceRefs = pieces.map((p) => ({
          artistId: placeholder(p),
          name: p.name,
          joinPhrase: p.joinPhrase,
          role: p.role,
        }));

        // ---- Everything that credits it
        const [tracks, albums, followers] = await Promise.all([
          prisma.track.findMany({
            where: {
              OR: [
                { artistId: combined.id },
                { credits: { some: { artistId: combined.id } } },
                { featuredArtists: { some: { id: combined.id } } },
              ],
            },
            select: { id: true, title: true },
          }),
          prisma.album.findMany({
            where: {
              OR: [
                { artistId: combined.id },
                { credits: { some: { artistId: combined.id } } },
                { featuredArtists: { some: { id: combined.id } } },
              ],
            },
            select: { id: true, title: true },
          }),
          prisma.artistFollow.findMany({ where: { artistId: combined.id }, select: { userId: true } }),
        ]);

        type RowPlan = {
          title: string;
          before: string;
          after: string;
          credits: Credit[];
          clash: string | null;
        };
        const trackPlan: (RowPlan & { trackId: string })[] = [];
        for (const t of tracks) {
          const before = (await getTrackCredits(prisma, t.id)).map((c) => ({
            artistId: c.artist.id,
            name: c.artist.name,
            role: c.role,
            joinPhrase: c.joinPhrase,
          }));
          const after = substituteCombined(before, combined.id, pieceRefs);
          const lead = after.find((c) => c.role === "primary") ?? after[0];
          const clash =
            lead && !lead.artistId.startsWith("new:")
              ? await prisma.track.findFirst({
                  where: {
                    id: { not: t.id },
                    artistId: lead.artistId,
                    title: { equals: t.title, mode: "insensitive" },
                  },
                  select: { id: true },
                })
              : null;
          trackPlan.push({
            trackId: t.id,
            title: t.title,
            before: creditDisplay(before),
            after: creditDisplay(after),
            credits: after,
            clash: clash ? `"${t.title}" already exists for ${lead.name} (${clash.id}); merge them first` : null,
          });
        }
        const albumPlan: (RowPlan & { albumId: string })[] = [];
        for (const al of albums) {
          const before = (await getAlbumCredits(prisma, al.id)).map((c) => ({
            artistId: c.artist.id,
            name: c.artist.name,
            role: c.role,
            joinPhrase: c.joinPhrase,
          }));
          const after = substituteCombined(before, combined.id, pieceRefs);
          const lead = after.find((c) => c.role === "primary") ?? after[0];
          const clash =
            lead && !lead.artistId.startsWith("new:")
              ? await prisma.album.findFirst({
                  where: {
                    id: { not: al.id },
                    artistId: lead.artistId,
                    title: { equals: al.title, mode: "insensitive" },
                  },
                  select: { id: true },
                })
              : null;
          albumPlan.push({
            albumId: al.id,
            title: al.title,
            before: creditDisplay(before),
            after: creditDisplay(after),
            credits: after,
            clash: clash ? `"${al.title}" already exists for ${lead.name} (${clash.id}); merge them first` : null,
          });
        }
        const blocked = [...trackPlan, ...albumPlan].filter((p) => p.clash).length;
        const willDelete =
          a.deleteCombined !== false && blocked === 0 && !combined.ownerId;
        const plan = {
          combined: { id: combined.id, name: combined.name },
          into: pieces.map((p) => ({
            name: p.name,
            artistId: p.artistId,
            action: p.create ? "create" : "use existing",
            role: p.role === "featured" ? "featured" : "same as the combined artist",
            joinPhrase: p.joinPhrase,
          })),
          tracks: trackPlan.map(({ credits: _c, ...t }) => t),
          albums: albumPlan.map(({ credits: _c, ...t }) => t),
          followers: a.moveFollowers === false ? 0 : followers.length,
          altNamesDropped: combined.altNames,
          combinedArtist: willDelete
            ? "deleted"
            : combined.ownerId
              ? "kept: it is run by an Artist Studio account"
              : blocked
                ? "kept: some rows can't be moved (see clash)"
                : "kept",
          warnings: [
            ...(combined.bio ? ["The combined artist's bio is dropped"] : []),
            ...(combined.imageUrl ? ["The combined artist's image is dropped"] : []),
          ],
        };
        if (dryRun) return json({ dryRun: true, plan });

        // ---- Apply
        await prisma.$transaction(
          async (tx) => {
            const ids = new Map<string, string>();
            for (const p of pieces) {
              const id =
                p.artistId ??
                (
                  (await tx.artist.findFirst({
                    where: { name: { equals: p.name, mode: "insensitive" } },
                    select: { id: true },
                  })) ?? (await tx.artist.create({ data: { name: p.name }, select: { id: true } }))
                ).id;
              ids.set(placeholder(p), id);
            }
            const real = (c: Credit) => ({ ...c, artistId: ids.get(c.artistId) ?? c.artistId });
            for (const t of trackPlan) if (!t.clash) await setTrackCredits(tx, t.trackId, t.credits.map(real));
            for (const al of albumPlan)
              if (!al.clash) await setAlbumCredits(tx, al.albumId, al.credits.map(real));
            if (a.moveFollowers !== false && followers.length > 0) {
              await tx.artistFollow.createMany({
                data: followers.flatMap((f) =>
                  [...ids.values()].map((artistId) => ({ userId: f.userId, artistId })),
                ),
                skipDuplicates: true,
              });
            }
            if (willDelete) {
              await tx.artist.update({ where: { id: combined.id }, data: { altNames: [] } });
              await tx.artist.delete({ where: { id: combined.id } });
            }
          },
          { timeout: 120_000, maxWait: 10_000 },
        );
        forgetKnownArtistNames();
        return json({ dryRun: false, applied: plan });
      } catch (e) {
        return fail(errorMessage(e));
      }
    },
  );
}
