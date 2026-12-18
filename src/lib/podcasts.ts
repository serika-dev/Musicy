/**
 * Podcast import: fetch an RSS feed, parse the show and its episodes, and
 * upsert them. Episode audio is never copied: it streams from the publisher.
 */
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { XMLParser } from "fast-xml-parser";
import sharp from "sharp";
import { prisma } from "@/lib/db";
import { keyFromPublicUrl } from "@/lib/mcp/shared";
import { deleteFileFromB2, uploadFileToB2 } from "@/lib/r2-client";

const FEED_TIMEOUT_MS = 20_000;
const MAX_FEED_BYTES = 30 * 1024 * 1024;
const MAX_REDIRECTS = 5;
// Some feeds ship 3000px PNGs of 60MB+; we download them once and shrink.
const MAX_ARTWORK_BYTES = 100 * 1024 * 1024;
const ARTWORK_SIZE = 1400;
// A 66MB cover can take a while on a slow link; feeds keep the short timeout.
const ARTWORK_TIMEOUT_MS = 90_000;
/** Feeds older than this are refreshed in the background when viewed. */
export const STALE_AFTER_MS = 6 * 60 * 60 * 1000;

export interface ParsedEpisode {
  guid: string;
  title: string;
  description: string | null;
  audioUrl: string;
  audioType: string | null;
  duration: number;
  publishedAt: Date | null;
  imageUrl: string | null;
  season: number | null;
  episodeNumber: number | null;
  explicit: boolean;
}

export interface ParsedFeed {
  title: string;
  author: string | null;
  description: string | null;
  imageUrl: string | null;
  websiteUrl: string | null;
  language: string | null;
  categories: string[];
  explicit: boolean;
  episodes: ParsedEpisode[];
}

// ---------------------------------------------------------------- fetching

function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  const v6 = ip.toLowerCase();
  if (v6.startsWith("::ffff:")) return isPrivateAddress(v6.slice(7));
  return (
    v6 === "::" ||
    v6 === "::1" ||
    v6.startsWith("fc") ||
    v6.startsWith("fd") ||
    v6.startsWith("fe8") ||
    v6.startsWith("fe9") ||
    v6.startsWith("fea") ||
    v6.startsWith("feb")
  );
}

/** Only public http(s) hosts: feeds are fetched server-side. */
async function assertPublicUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("That isn't a valid URL");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:")
    throw new Error("Feed URLs must be http or https");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(host)
    ? [host]
    : (await lookup(host, { all: true }).catch(() => [])).map((a) => a.address);
  if (addresses.length === 0) throw new Error(`Can't resolve ${url.hostname}`);
  if (addresses.some(isPrivateAddress))
    throw new Error("Feed URL points at a private address");
  return url;
}

/** GET a public URL, following redirects ourselves so each hop is checked. */
async function fetchPublic(
  startUrl: string,
  opts: { maxBytes: number; accept: string; timeoutMs?: number },
): Promise<{ body: Buffer; contentType: string; finalUrl: string }> {
  let current = startUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const url = await assertPublicUrl(current);
    const res = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(opts.timeoutMs ?? FEED_TIMEOUT_MS),
      headers: { "User-Agent": "Musicy podcast fetcher", Accept: opts.accept },
    });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location)
        throw new Error(`Redirect without a location (${res.status})`);
      current = new URL(location, url).toString();
      continue;
    }
    if (!res.ok) throw new Error(`Request failed: HTTP ${res.status}`);
    const declared = Number(res.headers.get("content-length") ?? 0);
    if (declared > opts.maxBytes) throw new Error("Response is too large");
    const reader = res.body?.getReader();
    if (!reader) throw new Error("Empty response");
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > opts.maxBytes) {
        await reader.cancel();
        throw new Error("Response is too large");
      }
      chunks.push(value);
    }
    return {
      body: Buffer.concat(chunks),
      contentType: (res.headers.get("content-type") ?? "").split(";")[0].trim(),
      finalUrl: url.toString(),
    };
  }
  throw new Error("Too many redirects");
}

export async function fetchFeedXml(
  feedUrl: string,
): Promise<{ xml: string; finalUrl: string }> {
  const { body, finalUrl } = await fetchPublic(feedUrl, {
    maxBytes: MAX_FEED_BYTES,
    accept:
      "application/rss+xml, application/xml;q=0.9, text/xml;q=0.8, */*;q=0.5",
  });
  return { xml: body.toString("utf8"), finalUrl };
}

const IMAGE_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

/**
 * Copy show artwork onto our bucket (next/image only serves our own hosts,
 * and publishers' image URLs come and go). Returns null if it can't.
 */
async function rehostArtwork(
  podcastId: string,
  sourceUrl: string,
): Promise<string | null> {
  try {
    const { body, contentType } = await fetchPublic(sourceUrl, {
      maxBytes: MAX_ARTWORK_BYTES,
      accept: "image/*",
      timeoutMs: ARTWORK_TIMEOUT_MS,
    });
    if (!IMAGE_EXT[contentType] && !contentType.startsWith("image/"))
      return null;
    // Square, at most 1400px, JPEG: small enough for every card and player.
    const jpeg = await sharp(body, { limitInputPixels: 100_000_000 })
      .rotate()
      .resize(ARTWORK_SIZE, ARTWORK_SIZE, { fit: "cover", withoutEnlargement: true })
      .jpeg({ quality: 85, mozjpeg: true })
      .toBuffer();
    return await uploadFileToB2(
      `podcasts/${podcastId}/cover_${Date.now()}.jpg`,
      jpeg,
      "image/jpeg",
    );
  } catch (e) {
    console.error("Podcast artwork copy failed:", sourceUrl, e);
    return null;
  }
}

/** Keep imageUrl a copy of the feed's artwork, re-copying only when it changes. */
async function syncArtwork(
  podcast: {
    id: string;
    imageUrl: string | null;
    imageSourceUrl: string | null;
  },
  feedImage: string | null,
) {
  if (!feedImage || feedImage === podcast.imageSourceUrl) return;
  const copied = await rehostArtwork(podcast.id, feedImage);
  if (!copied) return;
  await prisma.podcast.update({
    where: { id: podcast.id },
    data: { imageUrl: copied, imageSourceUrl: feedImage },
  });
  const oldKey = podcast.imageUrl ? keyFromPublicUrl(podcast.imageUrl) : null;
  if (oldKey) await deleteFileFromB2(oldKey).catch(() => {});
}

// ---------------------------------------------------------------- parsing

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  textNodeName: "#text",
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
  cdataPropName: false,
  processEntities: true,
  htmlEntities: true,
  isArray: (name) =>
    name === "item" || name === "itunes:category" || name === "category",
});

type Node = Record<string, unknown> | string | undefined;

function text(node: unknown): string | null {
  if (node == null) return null;
  if (typeof node === "string") return node.trim() || null;
  if (typeof node === "number") return String(node);
  if (Array.isArray(node)) return text(node[0]);
  if (typeof node === "object") {
    const t = (node as Record<string, unknown>)["#text"];
    return typeof t === "string" || typeof t === "number" ? text(t) : null;
  }
  return null;
}

function attr(node: unknown, name: string): string | null {
  if (Array.isArray(node)) return attr(node[0], name);
  if (node && typeof node === "object") {
    const v = (node as Record<string, unknown>)[`@_${name}`];
    return typeof v === "string" ? v.trim() || null : null;
  }
  return null;
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

/** Show notes come as HTML; keep readable plain text with line breaks. */
export function htmlToText(html: string | null): string | null {
  if (!html) return null;
  const out = html
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/\s*(p|div|li|h[1-6])\s*>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === "#") {
        const code =
          e[1] === "x" || e[1] === "X"
            ? Number.parseInt(e.slice(2), 16)
            : Number.parseInt(e.slice(1), 10);
        return Number.isFinite(code) ? String.fromCodePoint(code) : m;
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return out ? out.slice(0, 20_000) : null;
}

/** itunes:duration is "HH:MM:SS", "MM:SS" or plain seconds. */
export function parseDuration(raw: string | null): number {
  if (!raw) return 0;
  const parts = raw.split(":").map((p) => Number.parseFloat(p));
  if (parts.some((p) => !Number.isFinite(p))) return 0;
  const seconds = parts.reduce((acc, p) => acc * 60 + p, 0);
  return Math.max(0, Math.round(seconds));
}

function parseDate(raw: string | null): Date | null {
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

function parseIntOrNull(raw: string | null): number | null {
  if (!raw) return null;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) ? n : null;
}

function isExplicit(raw: string | null): boolean {
  return !!raw && /^(yes|true|explicit)$/i.test(raw);
}

function collectCategories(nodes: unknown, out: Set<string>) {
  if (!Array.isArray(nodes)) return;
  for (const n of nodes) {
    const name = attr(n, "text");
    if (name) out.add(name);
    if (n && typeof n === "object")
      collectCategories((n as Record<string, unknown>)["itunes:category"], out);
  }
}

export function parseFeed(xml: string): ParsedFeed {
  let doc: Record<string, unknown>;
  try {
    doc = parser.parse(xml);
  } catch {
    throw new Error("That URL didn't return a valid RSS feed");
  }
  const rss = doc.rss as Record<string, unknown> | undefined;
  const channel = rss?.channel as Record<string, Node> | undefined;
  if (!channel) throw new Error("That URL isn't an RSS podcast feed");

  const title = text(channel.title);
  if (!title) throw new Error("The feed has no title");

  const channelImage =
    attr(channel["itunes:image"], "href") ??
    text((channel.image as Record<string, unknown> | undefined)?.url);

  const categories = new Set<string>();
  collectCategories(channel["itunes:category"], categories);

  const items = (channel.item as unknown as Record<string, Node>[]) ?? [];
  const episodes: ParsedEpisode[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const audioUrl = attr(item.enclosure, "url");
    if (!audioUrl || !/^https?:\/\//i.test(audioUrl)) continue;
    const epTitle = text(item.title) ?? "Untitled episode";
    const guid = (text(item.guid) ?? audioUrl).slice(0, 500);
    if (seen.has(guid)) continue;
    seen.add(guid);
    episodes.push({
      guid,
      title: epTitle.slice(0, 500),
      description: htmlToText(
        text(item["content:encoded"]) ??
          text(item.description) ??
          text(item["itunes:summary"]),
      ),
      audioUrl,
      audioType: attr(item.enclosure, "type"),
      duration: parseDuration(text(item["itunes:duration"])),
      publishedAt: parseDate(text(item.pubDate)),
      imageUrl: attr(item["itunes:image"], "href"),
      season: parseIntOrNull(text(item["itunes:season"])),
      episodeNumber: parseIntOrNull(text(item["itunes:episode"])),
      explicit: isExplicit(text(item["itunes:explicit"])),
    });
  }

  return {
    title: title.slice(0, 500),
    author:
      text(channel["itunes:author"]) ??
      text(
        (channel["itunes:owner"] as Record<string, unknown> | undefined)?.[
          "itunes:name"
        ],
      ),
    description: htmlToText(
      text(channel.description) ?? text(channel["itunes:summary"]),
    ),
    imageUrl: channelImage,
    websiteUrl: text(channel.link),
    language: text(channel.language),
    categories: [...categories].slice(0, 10),
    explicit: isExplicit(text(channel["itunes:explicit"])),
    episodes,
  };
}

// ---------------------------------------------------------------- storing

async function saveEpisodes(podcastId: string, episodes: ParsedEpisode[]) {
  const existing = await prisma.podcastEpisode.findMany({
    where: { podcastId },
    select: {
      id: true,
      guid: true,
      title: true,
      audioUrl: true,
      duration: true,
      imageUrl: true,
      description: true,
    },
  });
  const byGuid = new Map(existing.map((e) => [e.guid, e]));
  const fresh = episodes.filter((e) => !byGuid.has(e.guid));
  const changed = episodes.filter((e) => {
    const old = byGuid.get(e.guid);
    return (
      old &&
      (old.title !== e.title ||
        old.audioUrl !== e.audioUrl ||
        old.duration !== e.duration ||
        old.imageUrl !== e.imageUrl ||
        old.description !== e.description)
    );
  });

  if (fresh.length > 0) {
    for (let i = 0; i < fresh.length; i += 500) {
      await prisma.podcastEpisode.createMany({
        data: fresh.slice(i, i + 500).map((e) => ({ ...e, podcastId })),
        skipDuplicates: true,
      });
    }
  }
  for (const e of changed) {
    await prisma.podcastEpisode.update({
      where: { podcastId_guid: { podcastId, guid: e.guid } },
      data: e,
    });
  }
  return { added: fresh.length, updated: changed.length };
}

/** Add a podcast by feed URL, or refresh it if it's already there. */
export async function importPodcastFeed(feedUrl: string) {
  const trimmed = feedUrl.trim();
  const already = await prisma.podcast.findUnique({
    where: { feedUrl: trimmed },
  });
  if (already) return refreshPodcast(already.id);

  const { xml } = await fetchFeedXml(trimmed);
  const feed = parseFeed(xml);
  const { episodes, imageUrl: feedImage, ...show } = feed;
  const podcast = await prisma.podcast.create({
    data: { ...show, feedUrl: trimmed, lastFetchedAt: new Date() },
  });
  const counts = await saveEpisodes(podcast.id, episodes);
  await syncArtwork(podcast, feedImage);
  const saved = await prisma.podcast.findUniqueOrThrow({
    where: { id: podcast.id },
  });
  return { podcast: saved, ...counts, created: true };
}

/** Re-read a podcast's feed; records the error on the podcast if it fails. */
export async function refreshPodcast(podcastId: string) {
  const podcast = await prisma.podcast.findUnique({ where: { id: podcastId } });
  if (!podcast) throw new Error("Podcast not found");
  try {
    const { xml } = await fetchFeedXml(podcast.feedUrl);
    const { episodes, imageUrl: feedImage, ...show } = parseFeed(xml);
    const counts = await saveEpisodes(podcast.id, episodes);
    await syncArtwork(podcast, feedImage);
    const updated = await prisma.podcast.update({
      where: { id: podcast.id },
      data: { ...show, lastFetchedAt: new Date(), lastFetchError: null },
    });
    return { podcast: updated, ...counts, created: false };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await prisma.podcast.update({
      where: { id: podcast.id },
      data: {
        lastFetchedAt: new Date(),
        lastFetchError: message.slice(0, 500),
      },
    });
    throw e;
  }
}

/** Refresh in the background if the feed hasn't been read recently. */
export async function refreshIfStale(podcast: {
  id: string;
  lastFetchedAt: Date | null;
}) {
  if (
    podcast.lastFetchedAt &&
    Date.now() - podcast.lastFetchedAt.getTime() < STALE_AFTER_MS
  )
    return;
  await refreshPodcast(podcast.id).catch((e) =>
    console.error("Podcast refresh failed:", podcast.id, e),
  );
}

// ---------------------------------------------------------------- directory

export interface DirectoryResult {
  name: string;
  author: string | null;
  feedUrl: string;
  imageUrl: string | null;
  genre: string | null;
  episodeCount: number | null;
}

/** Search the Apple Podcasts directory for feed URLs (no key needed). */
export async function searchPodcastDirectory(
  term: string,
): Promise<DirectoryResult[]> {
  const url = new URL("https://itunes.apple.com/search");
  url.searchParams.set("media", "podcast");
  url.searchParams.set("entity", "podcast");
  url.searchParams.set("limit", "20");
  url.searchParams.set("term", term);
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`Directory search failed: HTTP ${res.status}`);
  const data = (await res.json()) as {
    results?: {
      collectionName?: string;
      artistName?: string;
      feedUrl?: string;
      artworkUrl600?: string;
      artworkUrl100?: string;
      primaryGenreName?: string;
      trackCount?: number;
    }[];
  };
  return (data.results ?? [])
    .filter((r) => r.feedUrl && r.collectionName)
    .map((r) => ({
      name: r.collectionName as string,
      author: r.artistName ?? null,
      feedUrl: r.feedUrl as string,
      imageUrl: r.artworkUrl600 ?? r.artworkUrl100 ?? null,
      genre: r.primaryGenreName ?? null,
      episodeCount: r.trackCount ?? null,
    }));
}

/** Delete a podcast (episodes, subscriptions and progress cascade) and its artwork. */
export async function deletePodcast(podcastId: string): Promise<boolean> {
  const podcast = await prisma.podcast.findUnique({
    where: { id: podcastId },
    select: { imageUrl: true },
  });
  if (!podcast) return false;
  await prisma.podcast.delete({ where: { id: podcastId } });
  const key = keyFromPublicUrl(podcast.imageUrl);
  if (key) await deleteFileFromB2(key).catch(() => {});
  return true;
}
