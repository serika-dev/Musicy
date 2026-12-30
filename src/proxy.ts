import { type NextRequest, NextResponse } from "next/server";

const NO_STORE =
  "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0, s-maxage=0, no-transform";

// Public catalogue reads that may be reused by the visitor's own browser for
// a short while (and served stale while refreshing). "private": Cloudflare
// never shares them between visitors, since a few fields depend on who asks.
const BROWSER_CACHEABLE_API = [
  /^\/api\/albums\/[^/]+$/,
  /^\/api\/artists\/[^/]+(\/(tracks|albums))?$/,
  /^\/api\/search$/,
  /^\/api\/genres$/,
  /^\/api\/settings\/public$/,
];
const SHORT_PRIVATE_CACHE = "private, max-age=30, stale-while-revalidate=300";

export function proxy(request: NextRequest) {
  const response = NextResponse.next();
  const pathname = request.nextUrl.pathname;
  const accept = request.headers.get("accept") ?? "";
  const isAppRouteRequest =
    request.method === "GET" &&
    (accept.includes("text/html") ||
      accept.includes("text/x-component") ||
      request.headers.has("rsc") ||
      request.nextUrl.searchParams.has("_rsc")) &&
    !pathname.startsWith("/_next/") &&
    pathname !== "/sw.js";
  const isApiRequest = pathname.startsWith("/api/");

  if (
    isApiRequest &&
    request.method === "GET" &&
    BROWSER_CACHEABLE_API.some((re) => re.test(pathname))
  ) {
    response.headers.set("Cache-Control", SHORT_PRIVATE_CACHE);
    response.headers.set("CDN-Cache-Control", "no-store");
    response.headers.set("Cloudflare-CDN-Cache-Control", "no-store");
  } else if (isAppRouteRequest || isApiRequest) {
    response.headers.set("Cache-Control", NO_STORE);
    response.headers.set("CDN-Cache-Control", "no-store");
    response.headers.set("Cloudflare-CDN-Cache-Control", "no-store");
  }

  response.headers.set("X-Content-Type-Options", "nosniff");

  // Google may call the API (it needs it to draw the pages), but the answers
  // themselves don't belong in search results. Not blocked in robots.txt for
  // that reason.
  if (isApiRequest) response.headers.set("X-Robots-Tag", "noindex");

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|art/|favicon.ico|icon.svg|icon.png|manifest.json).*)",
  ],
};
