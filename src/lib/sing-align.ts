/**
 * Fine alignment of a song and its instrumental.
 *
 * The stored offset is in milliseconds, but blending two recordings needs them
 * to line up to the sample, or they cancel each other out in places and sound
 * hollow. Some official pairs also run at very slightly different speeds (a
 * few thousandths of a percent), which adds up over a song.
 */
export interface FineAlignment {
  /**
   * Position in the instrumental = position in the song * rate + offset, in
   * samples.
   */
  offset: number;
  rate: number;
  /** Multiply the instrumental by this to match the song's loudness. */
  gain: number;
  /** Close enough to blend. Otherwise only switch between the two. */
  blend: boolean;
}

const WINDOW = 4096;
const WINDOWS = 15;
/**
 * How far off the stored offset may be. Mostly for browsers, which each trim
 * the silence at the start of an MP3 in their own way.
 */
const REACH_SEC = 0.06;
/** The first, rough search averages this many samples into one. */
const COARSE = 4;
/** Samples a window may be away from the others and still agree. */
const SAME = 2;
/** Real speed differences are around 0.00002. */
const MAX_SKEW = 0.0002;

function median(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b);
  return s[s.length >> 1];
}

interface Match {
  at: number;
  lag: number;
  score: number;
  gain: number;
}

/** The shift at which `piece` looks most like `within`, and how much. */
function slide(piece: Float32Array, within: Float32Array) {
  const n = piece.length;
  let piecePower = 0;
  let power = 0;
  for (let i = 0; i < n; i++) {
    piecePower += piece[i] ** 2;
    power += within[i] ** 2;
  }
  const best = { shift: 0, score: 0, gain: 1 };
  for (let k = 0; k + n <= within.length; k++) {
    if (power > 1e-9) {
      let dot = 0;
      for (let i = 0; i < n; i++) dot += piece[i] * within[k + i];
      const score = dot / Math.sqrt(power * piecePower);
      if (score > best.score) {
        best.shift = k;
        best.score = score;
        best.gain = dot / power;
      }
    }
    power += (within[k + n] ?? 0) ** 2 - within[k] ** 2;
  }
  return best;
}

function shrink(x: Float32Array) {
  const out = new Float32Array(Math.floor(x.length / COARSE));
  for (let i = 0; i < out.length; i++) {
    let sum = 0;
    for (let j = 0; j < COARSE; j++) sum += x[i * COARSE + j];
    out[i] = sum / COARSE;
  }
  return out;
}

/** Where a piece of the song fits best in the instrumental. */
function bestLag(
  song: Float32Array,
  instrumental: Float32Array,
  at: number,
  from: number,
  reach: number,
): Match | null {
  const piece = song.subarray(at, at + WINDOW);
  // Quieter than -60 dB on average says nothing about timing.
  if (piece.reduce((sum, x) => sum + x * x, 0) < WINDOW * 1e-6) return null;
  const within = instrumental.subarray(from, from + 2 * reach + WINDOW);
  const rough = slide(shrink(piece), shrink(within)).shift * COARSE;
  const near = Math.max(0, rough - 2 * COARSE);
  const exact = slide(
    piece,
    within.subarray(near, rough + 2 * COARSE + WINDOW),
  );
  return {
    at,
    lag: near + exact.shift - reach,
    score: exact.score,
    gain: exact.gain,
  };
}

export function alignFine(
  song: Float32Array,
  instrumental: Float32Array,
  sampleRate: number,
  offsetMs: number,
): FineAlignment {
  const base = Math.round((offsetMs / 1000) * sampleRate);
  const reach = Math.round(REACH_SEC * sampleRate);
  const found: Match[] = [];
  for (let w = 1; w <= WINDOWS; w++) {
    const at = Math.floor((song.length * w) / (WINDOWS + 1));
    const from = at + base - reach;
    if (from < 0 || from + 2 * reach + WINDOW >= instrumental.length) continue;
    if (at + WINDOW > song.length) continue;
    const m = bestLag(song, instrumental, at, from, reach);
    if (m) found.push(m);
  }

  // Repeated bars can match one bar off, so go by what most windows agree on:
  // either a fixed distance, or one that grows steadily.
  const good = found.filter((f) => f.score > 0.3);
  const slopes: number[] = [];
  for (let i = 0; i < good.length; i++)
    for (let j = i + 1; j < good.length; j++)
      slopes.push((good[j].lag - good[i].lag) / (good[j].at - good[i].at));
  let agree: Match[] = [];
  let skew = 0;
  for (const s of slopes.length ? [0, median(slopes)] : []) {
    if (Math.abs(s) > MAX_SKEW) continue;
    for (const c of good) {
      const near = good.filter(
        (f) => Math.abs(f.lag - c.lag - s * (f.at - c.at)) <= SAME,
      );
      if (near.length > agree.length) {
        agree = near;
        skew = s;
      }
    }
  }
  // Five windows landing within two samples of each other is no accident.
  if (agree.length < 5) return { offset: base, rate: 1, gain: 1, blend: false };
  const lag = median(agree.map((f) => f.lag - skew * f.at));
  return {
    offset: base + lag,
    rate: 1 + skew,
    gain: Math.min(4, Math.max(0.05, median(agree.map((f) => f.gain)))),
    blend: true,
  };
}
