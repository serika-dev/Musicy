/**
 * Finding your way in an MP3 without downloading all of it.
 *
 * At a constant bitrate every frame holds the same stretch of time, so the
 * bytes for "ten seconds from 1:20" can be worked out, fetched and decoded by
 * themselves. That is what lets Sing start at once.
 */
export interface Mp3Layout {
  /** Byte where the first frame of music starts. */
  start: number;
  /** Bytes a frame takes on average; frames differ by at most one. */
  frameBytes: number;
  frameSamples: number;
  sampleRate: number;
  /** Samples at the very start that players leave out. */
  skip: number;
  /** The parts of a frame's header that every frame shares. */
  mark: [number, number];
}

const KBPS = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const HZ = [44100, 48000, 32000];
const FRAME_SAMPLES = 1152;
/** What an MP3 decoder itself adds before the first sample. */
const DECODER_DELAY = 529;

const text = (b: Uint8Array, at: number, length: number) =>
  String.fromCharCode(...b.subarray(at, at + length));

/** Null when it isn't an MP3 at a constant bitrate. Needs the first few KB. */
export function readMp3Layout(b: Uint8Array): Mp3Layout | null {
  let at = 0;
  if (text(b, 0, 3) === "ID3")
    at =
      10 +
      ((b[6] & 127) << 21) +
      ((b[7] & 127) << 14) +
      ((b[8] & 127) << 7) +
      (b[9] & 127);
  // MPEG 1 layer 3, the only kind made for the library.
  if (at + 200 > b.length || b[at] !== 0xff || (b[at + 1] & 0xfe) !== 0xfa)
    return null;
  const kbps = KBPS[b[at + 2] >> 4];
  const sampleRate = HZ[(b[at + 2] >> 2) & 3];
  if (!kbps || !sampleRate) return null;
  const frameBytes = (144_000 * kbps) / sampleRate;
  const mark: [number, number] = [b[at + 1], b[at + 2] & 0xfc];

  // The first frame may be a note about the file instead of music.
  const mono = b[at + 3] >> 6 === 3;
  const note = at + 4 + (mono ? 17 : 32);
  const kind = text(b, note, 4);
  if (kind === "Xing") return null;
  let skip = 0;
  if (kind === "Info") {
    // Optional fields come before the encoder's name, then its delay.
    const flags = b[note + 7];
    const encoder =
      note +
      8 +
      (flags & 1 ? 4 : 0) +
      (flags & 2 ? 4 : 0) +
      (flags & 4 ? 100 : 0) +
      (flags & 8 ? 4 : 0);
    if (encoder + 24 > b.length) return null;
    const delay = (b[encoder + 21] << 4) | (b[encoder + 22] >> 4);
    if (delay) skip = delay + DECODER_DELAY;
    at += Math.floor(frameBytes) + ((b[at + 2] >> 1) & 1);
  }
  return {
    start: at,
    frameBytes,
    frameSamples: FRAME_SAMPLES,
    sampleRate,
    skip,
    mark,
  };
}

/** Frames before the ones wanted, as the first of a piece decode badly. */
const RUN_UP = 4;

/** Which bytes hold `seconds` of music from `from`, and the first frame there. */
export function pieceRange(l: Mp3Layout, from: number, seconds: number) {
  const frameAt = (sec: number) =>
    Math.floor((sec * l.sampleRate + l.skip) / l.frameSamples);
  const first = Math.max(0, frameAt(Math.max(0, from)) - RUN_UP);
  const last = frameAt(Math.max(0, from) + seconds) + 1;
  return {
    first,
    // A byte or two early: whole frames are found with `trimPiece`.
    begin: Math.max(l.start, l.start + Math.floor(first * l.frameBytes) - 2),
    end: l.start + Math.ceil(last * l.frameBytes),
  };
}

/** Cuts off what comes before the first whole frame. Null if there is none. */
export function trimPiece(l: Mp3Layout, bytes: ArrayBuffer) {
  const b = new Uint8Array(bytes);
  const isFrame = (i: number) =>
    b[i] === 0xff && b[i + 1] === l.mark[0] && (b[i + 2] & 0xfc) === l.mark[1];
  for (let i = 0; i <= 6 && i + 3 < b.length; i++) {
    const next = i + Math.floor(l.frameBytes) + ((b[i + 2] >> 1) & 1);
    if (isFrame(i) && (next + 3 >= b.length || isFrame(next)))
      return bytes.slice(i);
  }
  return null;
}

/** Where in the song a decoded piece starts, in seconds. */
export const pieceTime = (l: Mp3Layout, first: number) =>
  (first * l.frameSamples - l.skip) / l.sampleRate;
