import { describe, expect, test } from "bun:test";
import {
  pieceRange,
  pieceTime,
  readMp3Layout,
  trimPiece,
} from "@/lib/mp3-piece";

/** A made-up 320 kbps file: silence, but with real frame headers. */
function mp3({ id3 = 0, note = "Info", frames = 400, delay = 1105 } = {}) {
  const size = (n: number) =>
    Math.floor(((n + 1) * 144_000 * 320) / 44100) -
    Math.floor((n * 144_000 * 320) / 44100);
  const out: number[] = [];
  if (id3)
    out.push(
      0x49,
      0x44,
      0x33,
      4,
      0,
      0,
      0,
      0,
      (id3 - 10) >> 7,
      (id3 - 10) & 127,
      ...Array(id3 - 10).fill(0),
    );
  const at: number[] = [];
  const frame = (length: number) => {
    const f = new Array(length).fill(0);
    f[0] = 0xff;
    f[1] = 0xfb;
    f[2] = 0xe0 | (length === 1045 ? 2 : 0);
    f[3] = 0;
    return f;
  };
  const first = frame(1044);
  [...note].forEach((c, i) => {
    first[36 + i] = c.charCodeAt(0);
  });
  first[36 + 7] = 15;
  first[36 + 8 + 112 + 21] = delay >> 4;
  first[36 + 8 + 112 + 22] = (delay & 15) << 4;
  out.push(...first);
  for (let n = 0; n < frames; n++) {
    at.push(out.length);
    out.push(...frame(size(n)));
  }
  return { bytes: new Uint8Array(out), at };
}

describe("reading a piece of an MP3", () => {
  const { bytes, at } = mp3({ id3: 225 });
  const l = readMp3Layout(bytes)!;

  test("finds where the music starts, past the tags and the note", () => {
    expect(l.start).toBe(at[0]);
    expect([l.sampleRate, l.skip]).toEqual([44100, 1634]);
  });

  test("a piece starts at exactly the frame it says", () => {
    for (const from of [0, 1.3, 4, 7.77]) {
      const { first, begin, end } = pieceRange(l, from, 2);
      const piece = trimPiece(l, bytes.slice(begin, end).buffer)!;
      const cut = end - begin - piece.byteLength + begin;
      expect(cut).toBe(at[first]);
      expect(pieceTime(l, first)).toBeLessThanOrEqual(from);
      expect(pieceTime(l, first)).toBeGreaterThan(from - 0.17);
      expect(end).toBeGreaterThanOrEqual(
        at[Math.ceil(((from + 2) * 44100) / 1152)],
      );
    }
  });

  test("leaves other files to the slow way", () => {
    expect(readMp3Layout(mp3({ note: "Xing" }).bytes)).toBeNull();
    expect(
      readMp3Layout(new TextEncoder().encode(`fLaC${"x".repeat(500)}`)),
    ).toBeNull();
    expect(readMp3Layout(new Uint8Array(10))).toBeNull();
    expect(trimPiece(l, new ArrayBuffer(3000))).toBeNull();
  });
});
