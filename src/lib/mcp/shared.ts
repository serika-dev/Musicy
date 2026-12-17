/** Helpers shared by the admin MCP tool modules. */
import { randomUUID } from "node:crypto";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import {
  B2_BUCKET,
  b2Client,
  getPublicUrl,
  uploadFileToB2,
} from "@/lib/r2-client";
import { fileExtension, imageMimeFor } from "@/lib/track-import";

export interface McpAdmin {
  id: string;
  email: string;
  username: string | null;
  displayName: string | null;
  keyName: string;
}

export const MAX_AUDIO_BYTES = 2 * 1024 * 1024 * 1024; // 2GB
export const MAX_IMAGE_BYTES = 25 * 1024 * 1024;

export function stagingPrefix(userId: string) {
  return `uploads/mcp/${userId}/`;
}

/** The original filename rides along in the key so title fallback still works. */
export function stagingKeyFor(userId: string, filename: string): string {
  const base = filename.replace(/^.*[\\/]/, "");
  const ext = fileExtension(base);
  const name = Buffer.from(base.slice(0, 180)).toString("base64url");
  return `${stagingPrefix(userId)}${randomUUID()}/${name}.${ext}`;
}

export function filenameFromStagingKey(key: string): string {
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

export function assertOwnStagingKey(userId: string, key: string) {
  if (!key.startsWith(stagingPrefix(userId)) || key.includes("..")) {
    throw new Error(
      `${key} is not one of your upload staging keys (get one from create_upload_urls)`,
    );
  }
}

export async function readObject(
  key: string,
  maxBytes: number,
): Promise<Buffer> {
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

export async function deleteObject(key: string) {
  await b2Client
    .send(new DeleteObjectCommand({ Bucket: B2_BUCKET, Key: key }))
    .catch(() => {});
}

/** Storage key of a URL we serve from our own bucket, or null for anything else. */
export function keyFromPublicUrl(
  url: string | null | undefined,
): string | null {
  if (!url) return null;
  const base = getPublicUrl("");
  if (!url.startsWith(base)) return null;
  const key = decodeURIComponent(url.slice(base.length));
  return key && !key.includes("..") ? key : null;
}

/** Best-effort removal of a file we stored, given its public URL. */
export async function deleteStoredUrl(url: string | null | undefined) {
  const key = keyFromPublicUrl(url);
  if (key) await deleteObject(key);
}

/**
 * An image from either a staged upload (consumed: the staging copy is
 * deleted) or an https URL, re-hosted on our bucket under `keyBase`.
 */
export async function storeImage(
  admin: McpAdmin,
  source: { stagingKey?: string; url?: string },
  keyBase: string,
): Promise<string> {
  let data: Buffer;
  let mime: string;
  if (source.stagingKey) {
    assertOwnStagingKey(admin.id, source.stagingKey);
    const m = imageMimeFor(filenameFromStagingKey(source.stagingKey));
    if (!m) throw new Error("That staging key is not an image");
    data = await readObject(source.stagingKey, MAX_IMAGE_BYTES);
    mime = m;
  } else if (source.url) {
    const u = new URL(source.url);
    if (u.protocol !== "https:") throw new Error("Image URLs must be https");
    const res = await fetch(u, { signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`Image download failed: HTTP ${res.status}`);
    mime = (res.headers.get("content-type") ?? "").split(";")[0].trim();
    if (!/^image\/(jpeg|png|webp|gif|avif)$/.test(mime))
      throw new Error(`Not an image (${mime || "no content-type"})`);
    data = Buffer.from(await res.arrayBuffer());
    if (data.length > MAX_IMAGE_BYTES) throw new Error("Image is too large");
  } else {
    throw new Error("No image source given");
  }
  const ext =
    mime.split("/")[1] === "jpeg" ? "jpg" : (mime.split("/")[1] ?? "jpg");
  const url = await uploadFileToB2(
    `${keyBase}_${Date.now()}.${ext}`,
    data,
    mime,
  );
  if (source.stagingKey) await deleteObject(source.stagingKey);
  return url;
}

export function json(data: unknown): CallToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify(data, bigintSafe, 2) }],
    structuredContent: JSON.parse(JSON.stringify(data, bigintSafe)) as Record<
      string,
      unknown
    >,
  };
}

function bigintSafe(_key: string, value: unknown) {
  return typeof value === "bigint" ? Number(value) : value;
}

export function fail(message: string): CallToolResult {
  return { content: [{ type: "text", text: message }], isError: true };
}

export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export function shellQuote(s: string): string {
  return `'${s.replace(/'/g, `'\\''`)}'`;
}

/** Run `fn` over `items` with at most `limit` in flight, keeping order. */
export async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i], i);
      }
    }),
  );
  return out;
}
