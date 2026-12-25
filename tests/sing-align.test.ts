import { describe, expect, test } from "bun:test";
import { alignFine } from "../src/lib/sing-align";

const RATE = 44100;

// Deterministic noise, smoothed a little so it behaves like music.
function noise(length: number, seed: number) {
  const out = new Float32Array(length);
  let s = seed;
  let last = 0;
  for (let i = 0; i < length; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) | 0;
    last = 0.8 * last + 0.2 * (s / 2 ** 31);
    out[i] = last;
  }
  return out;
}

/** A song made of `music` (shifted and scaled) plus a voice. */
function pair(shift: number, gain: number, voiceLevel: number) {
  const instrumental = noise(RATE * 20, 1);
  const voice = noise(RATE * 20, 2);
  const song = new Float32Array(RATE * 20);
  for (let i = 0; i < song.length; i++)
    song[i] = gain * (instrumental[i + shift] ?? 0) + voiceLevel * voice[i];
  return { song, instrumental };
}

describe("alignFine", () => {
  test("finds the exact sample and the loudness under a voice", () => {
    const { song, instrumental } = pair(137, 0.8, 0.8);
    const a = alignFine(song, instrumental, RATE, 0);
    expect(a.offset).toBe(137);
    expect(a.gain).toBeGreaterThan(0.7);
    expect(a.gain).toBeLessThan(0.9);
    expect(a.blend).toBe(true);
  });

  test("corrects the rounding of a stored offset", () => {
    const { song, instrumental } = pair(-36_567, 1, 0.5);
    const a = alignFine(song, instrumental, RATE, -829);
    expect(a.offset).toBe(-36_567);
    expect(a.blend).toBe(true);
  });

  test("follows an instrumental that runs slightly faster", () => {
    const instrumental = noise(RATE * 60, 1);
    const voice = noise(RATE * 60, 2);
    const song = new Float32Array(RATE * 59);
    for (let i = 0; i < song.length; i++) {
      const p = i * 1.00002 + 40;
      const n = Math.floor(p);
      const f = p - n;
      song[i] =
        instrumental[n] * (1 - f) + instrumental[n + 1] * f + 0.5 * voice[i];
    }
    const a = alignFine(song, instrumental, RATE, 0);
    expect(a.blend).toBe(true);
    // Within two samples at the very end.
    const end = song.length;
    expect(
      Math.abs(end * a.rate + a.offset - (end * 1.00002 + 40)),
    ).toBeLessThan(2);
  });

  test("different recordings can only be switched between", () => {
    const a = alignFine(noise(RATE * 20, 5), noise(RATE * 20, 6), RATE, 100);
    expect(a).toEqual({ offset: 4410, rate: 1, gain: 1, blend: false });
  });

  test("silence and very short files don't pretend to match", () => {
    const quiet = new Float32Array(RATE * 20);
    expect(alignFine(quiet, quiet, RATE, 0).blend).toBe(false);
    const short = noise(1000, 1);
    expect(alignFine(short, short, RATE, 0).blend).toBe(false);
  });
});
