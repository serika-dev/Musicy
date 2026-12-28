/**
 * Everything a page needs to dress itself in its cover art. The phone apps use
 * the same rules (mobile/android .../ArtPalette.kt).
 *
 * `background` comes from the lower part of the cover, because that is the edge
 * the page continues from; `accent` is a second, contrasting colour from
 * anywhere in it. Both are nudged until text on them is readable, so a neon or
 * white sleeve can't produce an illegible page.
 */
export interface ArtPalette {
  background: Hsl;
  backgroundDeep: Hsl;
  /** Titles, icons and filled buttons. */
  accent: Hsl;
  /** Content placed on top of `accent`. */
  onAccent: Hsl;
  /** Secondary text: the background's own hue, lifted until readable. */
  soft: Hsl;
  /** Laid over blurred content inside glass controls. */
  glass: Hsl;
}

/** Hue 0-360, saturation and lightness 0-1. */
export type Hsl = readonly [h: number, s: number, l: number];
export interface Swatch {
  hsl: Hsl;
  population: number;
}
type Rgb = readonly [number, number, number];

export const DEFAULT_PALETTE: ArtPalette = {
  background: [240, 0.06, 0.03],
  backgroundDeep: [240, 0.06, 0.03],
  accent: [263, 0.85, 0.72],
  onAccent: [263, 0.6, 0.08],
  soft: [240, 0.04, 0.64],
  glass: [250, 0.15, 0.16],
};

/** Liked Songs has no cover, so it has colours of its own (as on the phones). */
export const LIKED_PALETTE: ArtPalette = {
  background: [329, 0.67, 0.21],
  backgroundDeep: [326, 0.64, 0.11],
  accent: [344, 1, 0.85],
  onAccent: [330, 0.72, 0.17],
  soft: [336, 0.6, 0.75],
  glass: [330, 0.62, 0.3],
};

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));

export function hslToRgb([h, s, l]: Hsl): Rgb {
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const c =
      l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255);
  };
  return [f(0), f(8), f(4)];
}

export function rgbToHsl([r, g, b]: Rgb): Hsl {
  const [x, y, z] = [r / 255, g / 255, b / 255];
  const max = Math.max(x, y, z);
  const min = Math.min(x, y, z);
  const d = max - min;
  const l = (max + min) / 2;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h =
    max === x
      ? ((y - z) / d) % 6
      : max === y
        ? (z - x) / d + 2
        : (x - y) / d + 4;
  return [(h * 60 + 360) % 360, clamp(s, 0, 1), l];
}

/** WCAG contrast ratio, 1 to 21. */
export function contrast(a: Hsl, b: Hsl): number {
  const luminance = (c: Hsl) => {
    const [r, g, bl] = hslToRgb(c).map((v) => {
      const u = v / 255;
      return u <= 0.03928 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
}

const WHITE: Hsl = [0, 0, 1];

export function buildPalette(base: Hsl, candidates: Swatch[]): ArtPalette {
  let [h, s, l] = base;
  // Strong colours can fill a page as they are. Weak ones turn to mud at that
  // brightness, so they go darker and get a little more colour.
  const strength = clamp((s - 0.15) / 0.4, 0, 1);
  if (s >= 0.06 && s <= 0.4) s = Math.min(s * 1.45, 0.45);
  s = Math.min(s, 0.82);
  l = clamp(l, 0.13, 0.2 + 0.22 * strength);
  while (contrast(WHITE, [h, s, l]) < 5.4 && l > 0.08) l -= 0.01;
  const background: Hsl = [h, s, l];

  const total = Math.max(
    1,
    candidates.reduce((n, c) => n + c.population, 0),
  );
  let pick: Hsl | null = null;
  let best = Number.NEGATIVE_INFINITY;
  for (const { hsl, population } of candidates) {
    if (hsl[1] <= 0.18 || hsl[2] < 0.12 || hsl[2] > 0.95) continue;
    const gap = Math.abs(hsl[0] - h);
    const score =
      (Math.min(gap, 360 - gap) / 180) * 0.9 +
      hsl[1] * 0.45 +
      Math.min(population / total, 0.2) * 1.5;
    if (score > best) {
      best = score;
      pick = hsl;
    }
  }

  // A cover with no real colour gets a warm off-white instead of invented neon.
  const accentBase: Hsl = pick
    ? [pick[0], clamp(pick[1], 0.35, 0.92), clamp(pick[2], 0.68, 0.93)]
    : [h, Math.min(s, 0.2), clamp(l, 0.88, 0.93)];
  const accent = lift(accentBase, background, 4.6);
  const soft = lift([h, Math.min(s, 0.6), 0.62], background, 4.5);

  let ink = Math.min(l, 0.2);
  while (contrast([h, s, ink], accent) < 4.6 && ink > 0.02) ink -= 0.01;

  return {
    background,
    backgroundDeep: [h, s, l * 0.7],
    accent,
    onAccent: [h, s, ink],
    soft,
    glass: [h, s, Math.min(l + 0.07, 0.46)],
  };
}

/** Lightens a colour until it reads on `against`. */
function lift([h, s, l]: Hsl, against: Hsl, ratio: number): Hsl {
  let light = l;
  while (contrast([h, s, light], against) < ratio && light < 0.97)
    light += 0.01;
  return [h, s, light];
}

/** Groups similar pixels and returns the largest groups, each averaged. */
export function quantize(
  data: ArrayLike<number>,
  width: number,
  fromRow: number,
  toRow: number,
  limit: number,
): Swatch[] {
  const buckets = new Map<
    number,
    [n: number, r: number, g: number, b: number]
  >();
  for (let i = fromRow * width * 4; i < toRow * width * 4; i += 4) {
    if (data[i + 3] < 128) continue;
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const bucket = buckets.get(key);
    if (bucket) {
      bucket[0]++;
      bucket[1] += r;
      bucket[2] += g;
      bucket[3] += b;
    } else buckets.set(key, [1, r, g, b]);
  }
  return [...buckets.values()]
    .sort((a, b) => b[0] - a[0])
    .slice(0, limit)
    .map(([n, r, g, b]) => ({
      hsl: rgbToHsl([r / n, g / n, b / n]),
      population: n,
    }));
}

/** Null when the pixels hold nothing usable (e.g. a fully transparent image). */
export function paletteFromPixels(
  data: ArrayLike<number>,
  width: number,
  height: number,
): ArtPalette | null {
  const lower = quantize(data, width, Math.floor(height * 0.55), height, 12);
  if (lower.length === 0) return null;
  // Favour area, but let a colourful patch beat a slightly larger grey one.
  const weight = (s: Swatch) => s.population * (0.35 + s.hsl[1]);
  const base = lower.reduce((a, b) => (weight(b) > weight(a) ? b : a));
  return buildPalette(base.hsl, quantize(data, width, 0, height, 24));
}

/** "263 85% 66%", the form the theme tokens in globals.css use. */
export const triple = ([h, s, l]: Hsl) =>
  `${h.toFixed(1)} ${(s * 100).toFixed(1)}% ${(l * 100).toFixed(1)}%`;

export const css = (c: Hsl) => `hsl(${triple(c)})`;

/** The palette as CSS variables, for a `style` prop. */
export function paletteVars(p: ArtPalette): Record<`--${string}`, string> {
  return {
    "--art-bg": css(p.background),
    "--art-bg-deep": css(p.backgroundDeep),
    "--art-accent": css(p.accent),
    "--art-on-accent": css(p.onAccent),
    "--art-soft": css(p.soft),
    "--art-glass": css(p.glass),
    // Bare triples, so an art page can stand in for the theme tokens.
    "--art-accent-hsl": triple(p.accent),
    "--art-on-accent-hsl": triple(p.onAccent),
    "--art-soft-hsl": triple(p.soft),
  };
}
