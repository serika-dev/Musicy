/** Podcast tools for the admin MCP server: find, add, refresh, show/hide, delete. */
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { errorMessage, fail, json } from "@/lib/mcp/shared";
import {
  deletePodcast,
  importPodcastFeed,
  refreshPodcast,
  searchPodcastDirectory,
} from "@/lib/podcasts";

const id = z.string().min(1);

export function registerPodcastTools(server: McpServer) {
  server.registerTool(
    "list_podcasts",
    {
      title: "List podcasts",
      description:
        "Every podcast on Musicy (public and hidden) with episode/follower counts and the last feed error, if any.",
      inputSchema: {
        query: z.string().optional().describe("Filter by title or author"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ query }) => {
      const podcasts = await prisma.podcast.findMany({
        where: query
          ? {
              OR: [
                { title: { contains: query, mode: "insensitive" } },
                { author: { contains: query, mode: "insensitive" } },
              ],
            }
          : undefined,
        orderBy: { title: "asc" },
        select: {
          id: true,
          title: true,
          author: true,
          feedUrl: true,
          isPublic: true,
          categories: true,
          lastFetchedAt: true,
          lastFetchError: true,
          _count: { select: { episodes: true, subscriptions: true } },
        },
      });
      return json({ count: podcasts.length, podcasts });
    },
  );

  server.registerTool(
    "search_podcast_directory",
    {
      title: "Search podcast directory",
      description:
        "Search the Apple Podcasts directory for a show's RSS feed URL (to pass to add_podcast). Marks shows already on Musicy.",
      inputSchema: { query: z.string().min(1) },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ query }) => {
      try {
        const results = await searchPodcastDirectory(query);
        const existing = await prisma.podcast.findMany({
          where: { feedUrl: { in: results.map((r) => r.feedUrl) } },
          select: { id: true, feedUrl: true },
        });
        const added = new Map(existing.map((p) => [p.feedUrl, p.id]));
        return json({
          results: results.map((r) => ({
            ...r,
            podcastId: added.get(r.feedUrl) ?? null,
          })),
        });
      } catch (e) {
        return fail(errorMessage(e));
      }
    },
  );

  server.registerTool(
    "add_podcast",
    {
      title: "Add podcast",
      description:
        "Add a podcast from its RSS feed URL: reads the show and all its episodes (audio keeps streaming from the publisher) and copies the artwork. If the feed is already on Musicy it is refreshed instead.",
      inputSchema: {
        feedUrl: z.string().url(),
        isPublic: z
          .boolean()
          .optional()
          .describe("Default true; false adds it hidden"),
      },
      annotations: { openWorldHint: true },
    },
    async ({ feedUrl, isPublic }) => {
      try {
        const result = await importPodcastFeed(feedUrl);
        if (isPublic === false && result.podcast.isPublic) {
          await prisma.podcast.update({
            where: { id: result.podcast.id },
            data: { isPublic: false },
          });
        }
        return json({
          podcastId: result.podcast.id,
          title: result.podcast.title,
          author: result.podcast.author,
          created: result.created,
          episodesAdded: result.added,
          episodesUpdated: result.updated,
          url: `/podcasts/${result.podcast.id}`,
        });
      } catch (e) {
        return fail(errorMessage(e));
      }
    },
  );

  server.registerTool(
    "refresh_podcast",
    {
      title: "Refresh podcast",
      description:
        "Re-read a podcast's feed now to pick up new or changed episodes.",
      inputSchema: { podcastId: id },
      annotations: { openWorldHint: true },
    },
    async ({ podcastId }) => {
      try {
        const { podcast, added, updated } = await refreshPodcast(podcastId);
        return json({
          podcastId: podcast.id,
          title: podcast.title,
          episodesAdded: added,
          episodesUpdated: updated,
        });
      } catch (e) {
        return fail(errorMessage(e));
      }
    },
  );

  server.registerTool(
    "update_podcast",
    {
      title: "Update podcast",
      description:
        "Show or hide a podcast for listeners, or point it at a new feed URL (e.g. after the show moved hosts). Other fields come from the feed and are overwritten on refresh.",
      inputSchema: {
        podcastId: id,
        isPublic: z.boolean().optional(),
        feedUrl: z.string().url().optional(),
      },
    },
    async ({ podcastId, isPublic, feedUrl }) => {
      try {
        const podcast = await prisma.podcast.update({
          where: { id: podcastId },
          data: {
            ...(isPublic === undefined ? {} : { isPublic }),
            ...(feedUrl ? { feedUrl } : {}),
          },
          select: { id: true, title: true, isPublic: true, feedUrl: true },
        });
        if (feedUrl) await refreshPodcast(podcastId);
        return json(podcast);
      } catch (e) {
        return fail(errorMessage(e));
      }
    },
  );

  server.registerTool(
    "delete_podcast",
    {
      title: "Delete podcast",
      description:
        "Permanently delete a podcast with its episodes, everyone's follows and listening progress. To just take it off the site, use update_podcast with isPublic: false.",
      inputSchema: {
        podcastId: id,
        confirm: z
          .literal(true)
          .describe("Must be true: deletion is permanent"),
      },
      annotations: { destructiveHint: true },
    },
    async ({ podcastId }) => {
      const podcast = await prisma.podcast.findUnique({
        where: { id: podcastId },
        select: { title: true },
      });
      if (!podcast) return fail(`Podcast ${podcastId} not found`);
      await deletePodcast(podcastId);
      return json({ deleted: true, podcastId, title: podcast.title });
    },
  );
}
