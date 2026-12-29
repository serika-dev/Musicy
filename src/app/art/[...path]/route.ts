import type { NextRequest } from "next/server";
import { parseArtPath } from "@/lib/art-path";
import { ArtMissing, resizedArt } from "@/lib/art-resize";

export const runtime = "nodejs";

const FOREVER = "public, max-age=31536000, immutable";

/** GET /art/<width>/<bucket>/<key>.webp: a stored cover at the size it's shown. */
export async function GET(request: NextRequest) {
  const wanted = parseArtPath(request.nextUrl.pathname);
  if (!wanted)
    return new Response(null, {
      status: 404,
      headers: { "Cache-Control": "public, max-age=300" },
    });
  try {
    const picture = await resizedArt(wanted.source, wanted.width);
    return new Response(new Uint8Array(picture), {
      headers: {
        "Content-Type": "image/webp",
        "Content-Length": String(picture.length),
        "Cache-Control": FOREVER,
        // Colours are read from covers, also by apps on another address.
        "Access-Control-Allow-Origin": "*",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof ArtMissing) {
      return new Response(null, {
        status: 404,
        headers: { "Cache-Control": "public, max-age=300" },
      });
    }
    console.error("Resizing a cover failed:", error);
    return new Response(null, {
      status: 502,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
