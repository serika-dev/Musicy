/** Admin MCP tools for Sing mode: which instrumental each track plays. */
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { after } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import {
  clearInstrumental,
  describeInstrumental,
  ensureInstrumentalRenditions,
  linkInstrumental,
  matchTrack,
  resolveSuggestion,
  setVocalType,
  uploadInstrumental,
} from "@/lib/instrumentals";
import {
  assertOwnStagingKey,
  deleteObject,
  errorMessage,
  fail,
  filenameFromStagingKey,
  json,
  type McpAdmin,
  mapLimit,
  readObject,
} from "@/lib/mcp/shared";

const id = z.string().min(1);
const MAX_BYTES = 500 * 1024 * 1024;

export function registerInstrumentalTools(server: McpServer, admin: McpAdmin) {
  server.registerTool(
    "get_instrumental",
    {
      title: "Get a track's instrumental",
      description:
        "What a track plays in Sing mode: its type (vocal/instrumental/unknown), the linked, uploaded or separated instrumental with its timing offset, and open suggestions.",
      inputSchema: { trackId: id },
      annotations: { readOnlyHint: true },
    },
    async ({ trackId }) => {
      try {
        return json(await describeInstrumental(trackId));
      } catch (e) {
        return fail(errorMessage(e));
      }
    },
  );

  server.registerTool(
    "set_instrumental",
    {
      title: "Set a track's instrumental",
      description:
        "Choose what a track plays in Sing mode. Give one of: linkedTrackId (another library track; its timing is measured, `aligned: false` means the two don't line up), stagingKey (a file from create_upload_urls, attached to this track only), or automatic: true (drop the choice and match again). Also: vocalType marks the track itself as an instrumental (no Sing button, never processed) or as having vocals; singEnabled turns the Sing button on or off; offsetMs overrides the measured timing.",
      inputSchema: {
        trackId: id,
        linkedTrackId: id.optional(),
        stagingKey: id.optional(),
        automatic: z.literal(true).optional(),
        vocalType: z.enum(["vocal", "instrumental", "auto"]).optional(),
        singEnabled: z.boolean().optional(),
        offsetMs: z.number().int().min(-60_000).max(60_000).optional(),
      },
    },
    async (a) => {
      try {
        if (
          [a.linkedTrackId, a.stagingKey, a.automatic].filter(Boolean).length >
          1
        )
          return fail("Give only one of linkedTrackId, stagingKey, automatic");
        let aligned: boolean | undefined;
        if (a.vocalType) await setVocalType(a.trackId, a.vocalType);
        if (a.singEnabled !== undefined)
          await prisma.track.update({
            where: { id: a.trackId },
            data: { singDisabled: !a.singEnabled },
          });
        if (a.linkedTrackId) {
          ({ aligned } = await linkInstrumental(
            a.trackId,
            a.linkedTrackId,
            a.offsetMs,
          ));
        } else if (a.stagingKey) {
          assertOwnStagingKey(admin.id, a.stagingKey);
          const res = await uploadInstrumental(
            a.trackId,
            await readObject(a.stagingKey, MAX_BYTES),
            filenameFromStagingKey(a.stagingKey),
          );
          aligned = res.aligned;
          await deleteObject(a.stagingKey);
          after(() =>
            ensureInstrumentalRenditions(res.instrumentalId).catch((e) =>
              console.error("[mcp] instrumental tiers failed:", e),
            ),
          );
        } else if (a.automatic) {
          await clearInstrumental(a.trackId);
          await matchTrack(a.trackId);
        }
        if (a.offsetMs !== undefined && !a.linkedTrackId) {
          const { count } = await prisma.trackInstrumental.updateMany({
            where: { trackId: a.trackId },
            data: { offsetMs: a.offsetMs, manual: true },
          });
          if (!count) return fail("This track has no instrumental yet");
        }
        return json({ aligned, ...(await describeInstrumental(a.trackId)) });
      } catch (e) {
        return fail(errorMessage(e));
      }
    },
  );

  server.registerTool(
    "list_instrumental_suggestions",
    {
      title: "List instrumental suggestions",
      description:
        "Song/instrumental pairs whose titles match but whose audio didn't line up well enough to link automatically.",
      inputSchema: {
        limit: z.number().int().min(1).max(200).optional(),
        offset: z.number().int().min(0).optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ limit = 50, offset = 0 }) => {
      const where = { status: "pending" };
      const brief = {
        select: { id: true, title: true, duration: true, artistDisplay: true },
      };
      const [total, suggestions] = await Promise.all([
        prisma.instrumentalSuggestion.count({ where }),
        prisma.instrumentalSuggestion.findMany({
          where,
          orderBy: [{ score: "desc" }, { id: "asc" }],
          take: limit,
          skip: offset,
          select: {
            id: true,
            score: true,
            agreeing: true,
            windows: true,
            offsetMs: true,
            track: brief,
            instrumental: brief,
          },
        }),
      ]);
      return json({ total, offset, suggestions });
    },
  );

  server.registerTool(
    "review_instrumental_suggestions",
    {
      title: "Review instrumental suggestions",
      description:
        "Accept (link the pair) or reject (never suggest it again) suggestions from list_instrumental_suggestions.",
      inputSchema: {
        decisions: z
          .array(z.object({ suggestionId: id, accept: z.boolean() }))
          .min(1)
          .max(100),
      },
    },
    async ({ decisions }) =>
      json({
        results: await mapLimit(decisions, 2, async (d) => {
          try {
            const s = await prisma.instrumentalSuggestion.findUnique({
              where: { id: d.suggestionId },
              select: { trackId: true },
            });
            if (!s) throw new Error("Suggestion not found");
            await resolveSuggestion(s.trackId, d.suggestionId, d.accept);
            return { ...d, status: "ok" as const };
          } catch (e) {
            return { ...d, status: "failed" as const, error: errorMessage(e) };
          }
        }),
      }),
  );
}
