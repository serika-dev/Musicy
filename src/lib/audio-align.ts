/**
 * Does this instrumental line up with this song? An official instrumental is
 * the same recording minus the singer, so a cross-correlation of the two has
 * one sharp peak, at the same lag wherever in the song you look. A different
 * arrangement or edit has neither.
 */
import { spawn } from "node:child_process";

const RATE = 8000;
const WINDOW_SEC = 16;
const MAX_LAG_SEC = 8;

export interface Alignment {
  /** Add this to a position in the song to get the same moment in the instrumental. */
  offsetMs: number;
  /** Correlation at the peak, 0..1 (median over the windows that agree). */
  score: number;
  /** Windows that found the same lag, out of those compared. */
  agreeing: number;
  windows: number;
}

/** In-place radix-2 FFT. */
function fft(re: Float64Array, im: Float64Array, inverse = false) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inverse ? 2 : -2) * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    const half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = i; k < i + half; k++) {
        const xr = re[k + half] * cr - im[k + half] * ci;
        const xi = re[k + half] * ci + im[k + half] * cr;
        re[k + half] = re[k] - xr;
        im[k + half] = im[k] - xi;
        re[k] += xr;
        im[k] += xi;
        const t = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = t;
      }
    }
  }
  if (inverse)
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
}

/** Best normalised correlation of `needle` inside `hay`, and where it starts. */
function bestMatch(needle: Float32Array, hay: Float32Array) {
  let n = 1;
  while (n < needle.length + hay.length) n <<= 1;
  const ar = new Float64Array(n);
  const ai = new Float64Array(n);
  const br = new Float64Array(n);
  const bi = new Float64Array(n);
  ar.set(needle);
  br.set(hay);
  fft(ar, ai);
  fft(br, bi);
  for (let i = 0; i < n; i++) {
    // conj(A) * B
    const r = ar[i] * br[i] + ai[i] * bi[i];
    const m = ar[i] * bi[i] - ai[i] * br[i];
    br[i] = r;
    bi[i] = m;
  }
  fft(br, bi, true);

  let needleEnergy = 0;
  for (const v of needle) needleEnergy += v * v;
  let energy = 0;
  for (let i = 0; i < needle.length; i++) energy += hay[i] * hay[i];
  let best = 0;
  let at = 0;
  for (let lag = 0; lag + needle.length <= hay.length; lag++) {
    const d = Math.sqrt(needleEnergy * energy);
    // Polarity can be flipped between masters.
    const c = d > 1e-9 ? Math.abs(br[lag]) / d : 0;
    if (c > best) {
      best = c;
      at = lag;
    }
    const out = hay[lag];
    const next = hay[lag + needle.length] ?? 0;
    energy = Math.max(0, energy + next * next - out * out);
  }
  return { score: best, at };
}

const median = (v: number[]) =>
  [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)] ?? 0;

/** Compare two mono signals at 8 kHz. */
export function alignSignals(
  song: Float32Array,
  instrumental: Float32Array,
): Alignment {
  const win = WINDOW_SEC * RATE;
  const pad = MAX_LAG_SEC * RATE;
  const found: { lag: number; score: number }[] = [];
  for (const frac of [0.08, 0.25, 0.42, 0.59, 0.76]) {
    const start = Math.floor(song.length * frac);
    if (start + win > song.length) continue;
    const from = Math.max(0, start - pad);
    const hay = instrumental.subarray(
      from,
      Math.min(instrumental.length, start + win + pad),
    );
    if (hay.length < win) continue;
    const { score, at } = bestMatch(song.subarray(start, start + win), hay);
    found.push({ lag: from + at - start, score });
  }
  if (!found.length) return { offsetMs: 0, score: 0, agreeing: 0, windows: 0 };

  // The lag most windows agree on (within 5 ms).
  const tol = RATE * 0.005;
  let group: typeof found = [];
  for (const f of found) {
    const g = found.filter((x) => Math.abs(x.lag - f.lag) <= tol);
    const sum = (l: typeof found) => l.reduce((s, x) => s + x.score, 0);
    if (
      g.length > group.length ||
      (g.length === group.length && sum(g) > sum(group))
    )
      group = g;
  }
  return {
    offsetMs: Math.round((median(group.map((g) => g.lag)) / RATE) * 1000),
    score: Number(median(group.map((g) => g.score)).toFixed(3)),
    agreeing: group.length,
    windows: found.length,
  };
}

/** Decode a file or URL to mono 8 kHz samples. */
export function decodeMono(source: string): Promise<Float32Array> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      /*turbopackIgnore: true*/ process.env.FFMPEG_PATH || "ffmpeg",
      [
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        source,
        "-map",
        "0:a:0",
        "-ac",
        "1",
        "-ar",
        String(RATE),
        // Bass and kick say little about timing; drop them.
        "-af",
        "highpass=f=150",
        "-f",
        "f32le",
        "pipe:1",
      ],
      { stdio: ["ignore", "pipe", "pipe"] },
    );
    const chunks: Buffer[] = [];
    let err = "";
    child.stdout.on("data", (c: Buffer) => chunks.push(c));
    child.stderr.on("data", (d) => {
      err += d;
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0)
        return reject(
          new Error(`ffmpeg exited with ${code}: ${err.slice(-500)}`),
        );
      const buf = Buffer.concat(chunks);
      const out = new Float32Array(Math.floor(buf.length / 4));
      for (let i = 0; i < out.length; i++) out[i] = buf.readFloatLE(i * 4);
      resolve(out);
    });
  });
}

export async function alignFiles(
  songSource: string,
  instrumentalSource: string,
): Promise<Alignment> {
  const [a, b] = await Promise.all([
    decodeMono(songSource),
    decodeMono(instrumentalSource),
  ]);
  return alignSignals(a, b);
}
