import { describe, expect, test } from "bun:test";
import {
  loudness,
  mixGains,
  NO_BLEND_NOTE,
  percentLabel,
  SWITCH_PERCENT,
} from "../src/lib/sing-level";

describe("vocals slider", () => {
  test("0% is no vocals, 100% is the song untouched", () => {
    expect(mixGains(0, { gain: 0.8 })).toEqual({ song: 0, instrumental: 0.8 });
    expect(mixGains(1, { gain: 0.8 })).toEqual({ song: 1, instrumental: 0 });
  });

  test("the soft end is finer: 20% is a whisper, half way is a quarter", () => {
    expect(loudness(0.2)).toBeCloseTo(0.04);
    expect(loudness(0.5)).toBeCloseTo(0.25);
  });

  test("every step up is louder, and the music never changes loudness", () => {
    let last = -1;
    for (let p = 0; p <= 100; p++) {
      const { song, instrumental } = mixGains(p / 100);
      expect(song).toBeGreaterThan(last);
      expect(song + instrumental).toBeCloseTo(1);
      last = song;
    }
  });

  test("out of range is clamped", () => {
    expect(loudness(-1)).toBe(0);
    expect(loudness(3)).toBe(1);
  });

  test("different recordings are never played over each other", () => {
    for (let p = 0; p <= 100; p++) {
      const { song, instrumental } = mixGains(p / 100, { blend: false });
      expect(song * instrumental).toBe(0);
      // And they switch exactly where the listener is told they do.
      expect(song).toBe(p >= SWITCH_PERCENT ? 1 : 0);
    }
    expect(NO_BLEND_NOTE).toContain("off up to 70% and fully on from 71%");
  });

  test("the label is a percentage", () => {
    expect([0, 0.07, 0.355, 1].map(percentLabel)).toEqual([
      "0%",
      "7%",
      "36%",
      "100%",
    ]);
  });
});
