import type { MetadataRoute } from "next";

/**
 * /api/ stays open on purpose: most pages load their content from it, so
 * blocking it would show Google empty pages. API answers carry
 * "X-Robots-Tag: noindex" instead (src/proxy.ts), and so do the sign-in pages.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/dashboard"] },
  };
}
