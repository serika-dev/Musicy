import { describe, expect, test } from "bun:test";
import { alignSignals } from "../src/lib/audio-align";
import { parseInstrumentalTitle, songKey } from "../src/lib/instrumental-title";

const base = (t: string, artists: string[] = []) =>
  parseInstrumentalTitle(t, artists)?.base ?? null;

describe("parseInstrumentalTitle", () => {
  test.each([
    ["ChocoLove (Instrumental)", "ChocoLove"],
    ["そしてまたはじめる(Instrumental)", "そしてまたはじめる"],
    ["放送室 （Instrumental）", "放送室"],
    [
      "大切なお知らせ (feat. AZKi) [Instrumental]",
      "大切なお知らせ (feat. AZKi)",
    ],
    ["Guruguru Continue (Off Vocal Ver.)", "Guruguru Continue"],
    ["レッツ! fun fun time!(オリジナル・カラオケ)", "レッツ! fun fun time!"],
    ["Around the World  (Vocalless Mix)", "Around the World"],
    ["Million stars for you -Instrumental-", "Million stars for you"],
    ["音色 -Instrumental- (Instrumental)", "音色"],
    ["愛に撃たれてバイーInstrumentalー (Instrumental)", "愛に撃たれてバイ"],
    ["Flowers Instrumental", "Flowers"],
    ["GO!!! VOCALLESS MIX", "GO!!!"],
  ])("%s", (title, want) => expect(base(title)).toBe(want));

  test("keeps the version the instrumental belongs to", () => {
    expect(base("道徳と皿 (2025 ver. / Instrumental)")).toBe(
      "道徳と皿 (2025 ver.)",
    );
    expect(songKey(base("Red (Lofi Ver. Instrumental)") as string)).toBe(
      songKey("Red (Lofi Ver.)"),
    );
    expect(
      songKey(
        base(
          "fantastic dreamer -Monday Afternoon ver.- (off vocal ver.)",
        ) as string,
      ),
    ).toBe(songKey("fantastic dreamer -Monday Afternoon ver.-"));
  });

  test("ignores the artist's own name in the marker", () => {
    expect(base("GO!!!  (KARAOKE FLOW VOCALLESS version)", ["FLOW"])).toBe(
      "GO!!!",
    );
  });

  test("karaoke with one singer left in is not an instrumental", () => {
    expect(
      base("GO!!!  (KARAOKE FLOW with KEIGO version)", ["FLOW"]),
    ).toBeNull();
  });

  test.each([
    "Karaoke",
    "Battle Against A True Hero",
    "Christmas Time Is Here (Vocal)",
    "Instinct",
    "Instrumental",
    "(Instrumental)",
  ])("%s is left alone", (t) => expect(base(t)).toBeNull());
});

describe("songKey", () => {
  test("ignores features, case, width and a (Vocal) label", () => {
    expect(songKey("PPPP (feat. Hatsune Miku, Kasane Teto)")).toBe(
      songKey("pppp"),
    );
    expect(songKey("Christmas Time Is Here (Vocal)")).toBe(
      songKey("Christmas Time Is Here"),
    );
  });
  test("keeps versions apart", () =>
    expect(songKey("Red (Lofi Ver.)")).not.toBe(songKey("Red")));
});

describe("alignSignals", () => {
  // Deterministic noise standing in for a backing track and a singer.
  const noise = (n: number, seed: number) => {
    let x = seed;
    return Float32Array.from({ length: n }, () => {
      x = (x + 0x6d2b79f5) | 0;
      let t = Math.imul(x ^ (x >>> 15), 1 | x);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 2 ** 31 - 1;
    });
  };
  const len = 8000 * 90;
  const backing = noise(len, 1);
  const voice = noise(len, 99);
  const song = backing.map((v, i) => v + voice[i]);

  test("finds the offset of a shifted instrumental", () => {
    const shifted = new Float32Array(len + 4000);
    shifted.set(backing, 4000);
    const a = alignSignals(song, shifted);
    expect(a.offsetMs).toBe(500);
    expect(a.agreeing).toBe(a.windows);
    expect(a.score).toBeGreaterThan(0.5);
  });

  test("a different recording doesn't match", () =>
    expect(alignSignals(song, noise(len, 7)).score).toBeLessThan(0.1));
});
