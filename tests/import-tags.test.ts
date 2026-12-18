/**
 * Real FLAC files through the importer's tag reader and credit splitter (the
 * same calls importTrack makes, minus the database). Fixtures were made with:
 *   metaflac --set-tag=ARTIST=A --set-tag=ARTIST=B two-fields.flac
 *   metaflac --set-tag="ARTIST=A feat. B" feat.flac
 *   metaflac --set-tag="ARTIST=Earth, Wind & Fire" band.flac
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { creditsFromTags } from "../src/lib/artist-credits";
import { extractAudioMetadata } from "../src/lib/track-import";

async function creditsOf(file: string) {
  const buffer = readFileSync(join(import.meta.dir, "fixtures", file));
  const { metadata } = await extractAudioMetadata(buffer, file, "audio/flac");
  return creditsFromTags({
    artists: metadata.artistTags,
    artist: metadata.artistString,
    title: metadata.title,
  });
}

describe("import: tags to ordered credits", () => {
  test("two ARTIST fields -> [A, B], both primary, in order", async () => {
    const c = await creditsOf("two-fields.flac");
    expect(c.map((x) => [x.name, x.role])).toEqual([
      ["A", "primary"],
      ["B", "primary"],
    ]);
  });

  test("ARTIST=A feat. B -> [A, featured B]", async () => {
    const c = await creditsOf("feat.flac");
    expect(c.map((x) => [x.name, x.role])).toEqual([
      ["A", "primary"],
      ["B", "featured"],
    ]);
    expect(c[0].joinPhrase).toBe(" feat. ");
  });

  test("ARTIST=Earth, Wind & Fire -> one artist", async () => {
    const c = await creditsOf("band.flac");
    expect(c.map((x) => x.name)).toEqual(["Earth, Wind & Fire"]);
  });
});
