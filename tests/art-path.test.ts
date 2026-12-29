import { describe, expect, test } from "bun:test";
import { artPath, parseArtPath } from "@/lib/art-path";

const B2 = "https://f003.backblazeb2.com/file/SerikaMusic/";

describe("cover addresses", () => {
  test("go there and back", () => {
    const path = artPath(`${B2}covers/albums/a_b__2018__1.jpg`, 384);
    expect(path).toBe("/art/384/SerikaMusic/covers/albums/a_b__2018__1.jpg.webp");
    expect(parseArtPath(path as string)).toEqual({ width: 384, source: `${B2}covers/albums/a_b__2018__1.jpg` });
  });

  test("survive spaces and kanji", () => {
    const path = artPath(`${B2}covers/花譜 1.png`, 128) as string;
    expect(path).toMatch(/^[\x21-\x7e]+$/);
    expect(parseArtPath(path)?.source).toBe(new URL(`${B2}covers/花譜 1.png`).href);
  });

  test("both names of the storage lead to the same picture", () => {
    expect(artPath("https://s3.eu-central-003.backblazeb2.com/SerikaMusic/c/a.jpg", 64)).toBe(artPath(`${B2}c/a.jpg`, 64));
  });

  test("leave everything else alone", () => {
    for (const src of ["/local.png", "https://example.com/a.jpg", `${B2}audio/song.flac`, `${B2}`, "https://f003.backblazeb2.com/file/Other/a.jpg"])
      expect(artPath(src, 384)).toBeNull();
  });

  test("the server only fetches pictures from our own bucket", () => {
    for (const path of [
      "/art/385/SerikaMusic/a.jpg.webp",
      "/art/384/Other/a.jpg.webp",
      "/art/384/SerikaMusic/song.flac.webp",
      "/art/384/SerikaMusic/../Other/a.jpg.webp",
      "/art/384/SerikaMusic/%2e%2e/Other/a.jpg.webp",
      "/art/384/SerikaMusic/..%2fOther/a.jpg.webp",
      "/art/384/SerikaMusic/a.jpg?x=.jpg.webp",
      "/art/384/SerikaMusic/a.jpg",
    ])
      expect(parseArtPath(path)).toBeNull();
  });
});
