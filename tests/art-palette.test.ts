import { describe, expect, test } from "bun:test";
import {
  buildPalette,
  contrast,
  type Hsl,
  hslToRgb,
  paletteFromPixels,
  rgbToHsl,
} from "../src/lib/art-palette";

/** A square cover: top half one colour, bottom half another. */
function cover(top: number[], bottom: number[], size = 16) {
  const data: number[] = [];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++)
      data.push(...(y < size / 2 ? top : bottom), 255);
  return paletteFromPixels(data, size, size);
}

describe("art palette", () => {
  test("text is readable on every cover, however loud or pale", () => {
    for (let h = 0; h < 360; h += 24)
      for (const s of [0, 0.08, 0.3, 0.7, 1])
        for (const l of [0, 0.1, 0.35, 0.6, 0.9, 1])
          for (const other of [0, 90, 180]) {
            const p = buildPalette(
              [h, s, l],
              [
                { hsl: [h, s, l], population: 90 },
                { hsl: [(h + other) % 360, 0.9, 0.5], population: 10 },
              ],
            );
            expect(contrast([0, 0, 1], p.background)).toBeGreaterThanOrEqual(
              5.4,
            );
            expect(contrast(p.accent, p.background)).toBeGreaterThanOrEqual(
              4.5,
            );
            expect(contrast(p.soft, p.background)).toBeGreaterThanOrEqual(4.5);
            expect(contrast(p.onAccent, p.accent)).toBeGreaterThanOrEqual(4.5);
          }
  });

  test("the theme's own text stays readable on the tinted desktop shell", () => {
    // As in globals.css: [surface, share of the cover's colour in it].
    const surfaces: [Hsl, number][] = [
      [[240, 0.06, 0.03], 0.22],
      [[240, 0.05, 0.07], 0.26],
      // The top of the home panel, where its wash is strongest.
      [[240, 0.05, 0.07], 0.527],
    ];
    const muted: Hsl = [240, 0.04, 0.64];
    for (let h = 0; h < 360; h += 12)
      for (const s of [0, 0.3, 0.7, 1])
        for (const l of [0, 0.3, 0.6, 1]) {
          const { background } = buildPalette([h, s, l], []);
          surfaces.forEach(([base, share], i) => {
            const [a, b] = [hslToRgb(background), hslToRgb(base)];
            const mixed = rgbToHsl(
              [0, 1, 2].map((c) => a[c] * share + b[c] * (1 - share)) as [
                number,
                number,
                number,
              ],
            );
            expect(contrast([0, 0, 0.98], mixed)).toBeGreaterThanOrEqual(7);
            // Small quiet text sits on the first two; the wash only ever has
            // headings on it, which need 3.
            expect(contrast(muted, mixed)).toBeGreaterThanOrEqual(
              i < 2 ? 4.5 : 3,
            );
          });
        }
  });

  test("the page continues from the bottom of the cover, the accent from elsewhere", () => {
    const p = cover([40, 220, 60], [220, 20, 20]);
    expect(p).not.toBeNull();
    if (!p) return;
    expect(Math.min(p.background[0], 360 - p.background[0])).toBeLessThan(15);
    expect(p.accent[0]).toBeGreaterThan(90);
    expect(p.accent[0]).toBeLessThan(160);
  });

  test("a grey cover gets no invented colour", () => {
    const p = cover([90, 90, 90], [60, 60, 60]);
    expect(p?.accent[1]).toBeLessThanOrEqual(0.2);
  });

  test("nothing to read gives null, not a guess", () => {
    expect(paletteFromPixels(new Array(64).fill(0), 4, 4)).toBeNull();
  });

  test("rgb and hsl round-trip", () => {
    for (const rgb of [
      [255, 0, 0],
      [12, 200, 90],
      [30, 60, 240],
      [128, 128, 128],
    ] as const)
      expect(hslToRgb(rgbToHsl(rgb))).toEqual([...rgb]);
  });
});
