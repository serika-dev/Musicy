/**
 * An artwork for the sign-in page, always credited to its artist. The feed on
 * serika.art (hand-made art, checked as safe) sends no CORS headers, so the
 * browser can't ask it directly. This passes on that one fixed address and
 * nothing the visitor sends.
 */
const FEED = "https://serika.art/api/art/random";
const KEEP = 12;
const REFRESH_MS = 20_000;

export interface SignInArt {
  url: string;
  thumbnailUrl: string;
  artist: string;
  pageUrl: string;
}

const pool: SignInArt[] = [];
let lastFetch = 0;

const onSerika = (value: unknown): value is string =>
  typeof value === "string" && value.startsWith("https://cdn.serika.art/");

async function refresh() {
  lastFetch = Date.now();
  const res = await fetch(FEED, {
    cache: "no-store",
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) return;
  const art = await res.json();
  const id = Number(art?.post_id);
  if (!onSerika(art?.url) || !onSerika(art?.thumbnail_url)) return;
  if (typeof art.artist !== "string" || !Number.isSafeInteger(id)) return;
  const pageUrl = `https://serika.art/image/${id}`;
  if (pool.some((a) => a.pageUrl === pageUrl)) return;
  pool.push({
    url: art.url,
    thumbnailUrl: art.thumbnail_url,
    artist: art.artist,
    pageUrl,
  });
  if (pool.length > KEEP) pool.shift();
}

export async function GET() {
  // Visitors share a small pool, so a busy sign-in page asks serika.art for one
  // new artwork every 20 seconds at most. Only the very first one waits for it.
  if (Date.now() - lastFetch > REFRESH_MS) {
    const pending = refresh().catch(() => {});
    if (pool.length === 0) await pending;
  }
  const art = pool[Math.floor(Math.random() * pool.length)];
  return art ? Response.json(art) : new Response(null, { status: 204 });
}
