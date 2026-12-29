/**
 * Plays a song with its vocals at any volume.
 *
 * The song and its instrumental are decoded into memory and blended: the song
 * at `level` plus the instrumental at `1 - level` is exactly the music with
 * the vocals at `level`. Two streaming <audio> elements would drift apart;
 * two buffers started on the same clock can't.
 *
 * Whole songs take seconds to arrive, so it starts with a few seconds around
 * where the song is now and swaps in the rest without a gap.
 *
 * The player's own <audio> element stays in charge (position, seeking, end of
 * song, media keys). It's only muted while this makes the sound.
 */
import {
  type Mp3Layout,
  pieceRange,
  pieceTime,
  readMp3Layout,
  trimPiece,
} from "@/lib/mp3-piece";
import { alignFine } from "@/lib/sing-align";
import { mixGains } from "@/lib/sing-level";

/** Both recordings sit in memory uncompressed: about 45 MB a minute. */
export const MAX_SING_SEC = 12 * 60;
/** Further apart than this and lyrics or a seek would feel off. */
const MAX_DRIFT_SEC = 0.12;
const FADE_SEC = 0.02;
/** How much of the song the quick start fetches at a time. */
const PIECE_SEC = 12;
/** Fetch the next piece when this little is left. */
const REFILL_SEC = 6;
const HEAD_BYTES = 4096;

type Files = [song: ArrayBuffer, instrumental: ArrayBuffer];

/** A stretch of a recording; `at` is where in the recording it starts. */
interface Part {
  buffer: AudioBuffer;
  at: number;
}

interface Loaded {
  trackId: string;
  /** Missing at first when only the instrumental can be read in pieces. */
  song: Part | null;
  instrumental: Part;
  offsetSec: number;
  rate: number;
  gain: number;
  blend: boolean;
  /** The whole song, rather than a piece of it. */
  whole: boolean;
}

/** One recording that can be read a piece at a time. */
interface Source {
  layout: Mp3Layout;
  read: (begin: number, end: number) => Promise<ArrayBuffer>;
}

const address = (trackId: string, quality: string, instrumental: boolean) =>
  `/api/tracks/${trackId}/stream?quality=${quality}${instrumental ? "&version=instrumental" : ""}`;

async function download(url: string, signal?: AbortSignal) {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.arrayBuffer();
}

function fetchFiles(trackId: string, quality: string, signal?: AbortSignal) {
  return Promise.all([
    download(address(trackId, quality, false), signal),
    download(address(trackId, quality, true), signal),
  ]) as Promise<Files>;
}

/** Null when the server or the format doesn't allow reading in pieces. */
async function openSource(url: string): Promise<Source | null> {
  const stop = new AbortController();
  const res = await fetch(url, {
    headers: { Range: `bytes=0-${HEAD_BYTES - 1}` },
    signal: stop.signal,
  });
  if (res.status !== 206) {
    // The whole file is on its way; not what was asked for.
    stop.abort();
    return null;
  }
  const layout = readMp3Layout(new Uint8Array(await res.arrayBuffer()));
  if (!layout) return null;
  // Straight to where our server pointed, without asking it again.
  const file = res.url;
  return {
    layout,
    read: async (begin, end) => {
      const piece = await fetch(file, {
        headers: { Range: `bytes=${begin}-${end - 1}` },
      });
      if (piece.status !== 206) throw new Error(`HTTP ${piece.status}`);
      return piece.arrayBuffer();
    },
  };
}

function sourceFrom(file: ArrayBuffer): Source | null {
  const layout = readMp3Layout(new Uint8Array(file, 0, HEAD_BYTES));
  return (
    layout && { layout, read: async (begin, end) => file.slice(begin, end) }
  );
}

type Sources = Promise<[song: Source | null, instrumental: Source | null]>;

export class SingEngine {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private songGain: GainNode | null = null;
  private instrumentalGain: GainNode | null = null;
  private loaded: Loaded | null = null;
  /** A piece fetched before anyone pressed the button. */
  private early: Loaded | null = null;
  private fetching: { key: string; done: Promise<Loaded | null> } | null = null;
  private sources: { key: string; both: Sources } | null = null;
  private playing: {
    parts: { source: AudioBufferSourceNode; fade: GainNode }[];
    /** Song position at context time 0. */
    zero: number;
  } | null = null;
  private next: { trackId: string; files: Promise<Files> } | null = null;
  /** The song being loaded, for fetching more of it. */
  private job: { trackId: string; quality: string; offsetMs: number } | null =
    null;
  private level = 0;
  private off: () => void;

  constructor(
    private audio: HTMLAudioElement,
    /** Which track the <audio> element really has loaded. */
    private elementTrackId: () => string | null,
  ) {
    const sync = () => this.sync();
    const events = [
      "play",
      "playing",
      "pause",
      "waiting",
      "seeking",
      "seeked",
      "timeupdate",
      "ended",
      "emptied",
      "volumechange",
      "ratechange",
    ];
    for (const e of events) audio.addEventListener(e, sync);
    this.off = () => {
      for (const e of events) audio.removeEventListener(e, sync);
    };
  }

  private context() {
    if (!this.ctx) {
      this.ctx = new AudioContext({ latencyHint: "interactive" });
      this.out = this.ctx.createGain();
      this.out.connect(this.ctx.destination);
      this.songGain = this.ctx.createGain();
      this.instrumentalGain = this.ctx.createGain();
      this.songGain.connect(this.out);
      this.instrumentalGain.connect(this.out);
      // Locking a phone or taking a call can suspend it.
      this.ctx.onstatechange = () => this.sync();
    }
    return this.ctx;
  }

  /** Call from a tap or click, or the browser won't allow sound. */
  unlock() {
    const ctx = this.context();
    if (ctx.state !== "running") ctx.resume().catch(() => {});
  }

  /** Look up where a song's recordings are: a few KB, so pieces come fast. */
  open(trackId: string, quality: string): Sources {
    const key = `${trackId}:${quality}`;
    if (this.sources?.key === key) return this.sources.both;
    const both = Promise.all([
      openSource(address(trackId, quality, false)).catch(() => null),
      openSource(address(trackId, quality, true)).catch(() => null),
    ]) as Sources;
    this.sources = { key, both };
    // A failed look shouldn't stick.
    both.then(([, instrumental]) => {
      if (!instrumental && this.sources?.both === both) this.sources = null;
    });
    return both;
  }

  /** The button is about to be pressed: have the sound ready for it. */
  async warm(trackId: string, quality: string, offsetMs: number) {
    if (this.loaded?.trackId === trackId) return;
    const at = this.audio.currentTime;
    if (this.early?.trackId === trackId && this.left(this.early, at) > 4)
      return;
    const piece = await this.piece(trackId, quality, offsetMs, at);
    if (piece) this.early = piece;
  }

  /** Get the next song's files ready, so vocals don't slip in between. */
  prefetch(trackId: string, quality: string) {
    if (this.next?.trackId === trackId) return;
    const files = fetchFiles(trackId, quality);
    files.catch(() => {
      if (this.next?.trackId === trackId) this.next = null;
    });
    this.next = { trackId, files };
  }

  /**
   * Resolves to whether the vocals can be set to anything but on or off.
   * `onSound` is called as soon as the vocals are under control.
   */
  async load(
    trackId: string,
    quality: string,
    offsetMs: number,
    signal: AbortSignal,
    onSound?: () => void,
  ): Promise<boolean> {
    this.unlock();
    const ctx = this.context();
    this.job = { trackId, quality, offsetMs };
    if (this.next?.trackId === trackId) {
      // Already here, so the first piece comes out of memory.
      const files = await this.next.files.catch(() => null);
      if (files && !signal.aborted)
        this.sources = {
          key: `${trackId}:${quality}`,
          both: Promise.resolve([sourceFrom(files[0]), sourceFrom(files[1])]),
        };
    }
    signal.throwIfAborted();

    const early = this.early;
    this.early = null;
    const starting = (async () => {
      const at = this.audio.currentTime;
      const piece =
        early?.trackId === trackId && this.left(early, at) > 1
          ? early
          : await this.piece(trackId, quality, offsetMs, at);
      if (!piece || signal.aborted || this.loaded?.trackId === trackId) return;
      this.use(piece);
      onSound?.();
    })().catch((e) => console.warn("Sing couldn't start early:", e));

    const ready =
      this.next?.trackId === trackId
        ? await this.next.files.catch(() => null)
        : null;
    this.next = null;
    // The first piece goes first: it's what the listener is waiting for.
    if (!ready) await starting;
    signal.throwIfAborted();
    const files = ready ?? (await fetchFiles(trackId, quality, signal));
    await starting;
    const [song, instrumental] = await Promise.all(
      files.map((f) => ctx.decodeAudioData(f)),
    );
    signal.throwIfAborted();
    const fine = alignFine(
      song.getChannelData(0),
      instrumental.getChannelData(0),
      ctx.sampleRate,
      offsetMs,
    );
    this.use({
      trackId,
      song: { buffer: song, at: 0 },
      instrumental: { buffer: instrumental, at: 0 },
      offsetSec: fine.offset / ctx.sampleRate,
      rate: fine.rate,
      gain: fine.gain,
      blend: fine.blend,
      whole: true,
    });
    return fine.blend;
  }

  /** The slider: 0 = no vocals, 1 = the song as it is. */
  setLevel(level: number) {
    this.level = Math.min(1, Math.max(0, level));
    this.applyLevel(FADE_SEC);
    this.sync();
  }

  /** Give the sound back to the player. */
  unload() {
    this.stop();
    this.loaded = null;
    this.job = null;
    this.audio.muted = false;
  }

  destroy() {
    this.off();
    this.unload();
    this.next = null;
    this.early = null;
    this.sources = null;
    this.ctx?.close().catch(() => {});
    this.ctx = null;
  }

  /** A few seconds of both recordings from `at`, lined up. */
  private piece(
    trackId: string,
    quality: string,
    offsetMs: number,
    at: number,
  ): Promise<Loaded | null> {
    const key = `${trackId}:${quality}:${Math.floor(at / 3)}`;
    if (this.fetching?.key === key) return this.fetching.done;
    const done = (async () => {
      const ctx = this.context();
      const [songFile, instrumentalFile] = await this.open(trackId, quality);
      if (!instrumentalFile) return null;
      const cut = async (from: Source, sec: number): Promise<Part | null> => {
        const range = pieceRange(from.layout, sec, PIECE_SEC);
        const bytes = trimPiece(
          from.layout,
          await from.read(range.begin, range.end),
        );
        return (
          bytes && {
            buffer: await ctx.decodeAudioData(bytes),
            at: pieceTime(from.layout, range.first),
          }
        );
      };
      const offsetSec = offsetMs / 1000;
      const [song, instrumental] = await Promise.all([
        songFile ? cut(songFile, at).catch(() => null) : null,
        cut(instrumentalFile, at + offsetSec),
      ]);
      if (!instrumental) return null;
      const part = { trackId, song, instrumental, whole: false };
      if (!song) return { ...part, offsetSec, rate: 1, gain: 1, blend: false };
      const apart = song.at - instrumental.at;
      const fine = alignFine(
        song.buffer.getChannelData(0),
        instrumental.buffer.getChannelData(0),
        ctx.sampleRate,
        (offsetSec + apart) * 1000,
      );
      return {
        ...part,
        // Too short to measure a difference in speed.
        offsetSec: fine.offset / ctx.sampleRate - apart,
        rate: 1,
        gain: fine.gain,
        blend: fine.blend,
      };
    })();
    this.fetching = { key, done };
    const over = () => {
      if (this.fetching?.done === done) this.fetching = null;
    };
    done.then(over, over);
    return done;
  }

  /** Seconds of sound left from `position`; below 0 when it isn't covered. */
  private left(l: Loaded, position: number): number {
    if (l.whole) return Number.POSITIVE_INFINITY;
    const parts: [Part | null, number][] = [
      [l.song, position],
      [l.instrumental, position + l.offsetSec],
    ];
    let left = Number.POSITIVE_INFINITY;
    for (const [part, at] of parts) {
      if (!part) continue;
      // Before the very start of a recording there is only silence.
      if (at < part.at && part.at > 0.05) return -1;
      left = Math.min(left, part.at + part.buffer.duration - at);
    }
    // Without the song itself there's nothing to add vocals from.
    if (!l.song && mixGains(this.level, l).song > 0) return -1;
    return left;
  }

  /** Swap in another recording of the same moment, without a gap. */
  private use(loaded: Loaded) {
    // Go on from what is heard, not from the player's rougher clock.
    const at =
      this.playing && this.ctx && this.loaded?.trackId === loaded.trackId
        ? this.playing.zero + this.ctx.currentTime
        : null;
    const seamless = at !== null && this.left(loaded, at) > 0.5;
    this.stop();
    this.loaded = loaded;
    this.applyLevel(seamless ? FADE_SEC : 0);
    if (seamless) this.start(at);
    this.sync();
  }

  private applyLevel(fade: number) {
    if (!this.ctx || !this.songGain || !this.instrumentalGain) return;
    const { song, instrumental } = mixGains(this.level, this.loaded ?? {});
    const set = (p: AudioParam, x: number) =>
      fade
        ? p.setTargetAtTime(x, (this.ctx as AudioContext).currentTime, fade)
        : p.setValueAtTime(x, (this.ctx as AudioContext).currentTime);
    set(this.songGain.gain, song);
    set(this.instrumentalGain.gain, instrumental);
  }

  /** Make what's audible match the <audio> element. Safe to call any time. */
  private sync() {
    const { ctx, loaded, audio } = this;
    if (!ctx || !this.out || !loaded) return;
    const ours = this.elementTrackId() === loaded.trackId;
    const running = ctx.state === "running";
    const at = audio.currentTime;
    const left = this.left(loaded, at);
    if (ours && left < REFILL_SEC) this.refill(at, left);
    const covered = left > 0.05;
    // With our sound suspended, the player's is better than silence.
    audio.muted = ours && running && covered;
    this.out.gain.setTargetAtTime(audio.volume, ctx.currentTime, FADE_SEC);

    const wanted =
      ours &&
      running &&
      covered &&
      !audio.paused &&
      !audio.ended &&
      !audio.seeking &&
      audio.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA;
    if (!wanted) {
      this.stop();
      return;
    }
    if (this.playing) {
      const drift = this.playing.zero + ctx.currentTime - at;
      if (Math.abs(drift) < MAX_DRIFT_SEC) return;
      this.stop();
    }
    this.start(at);
  }

  /** The rest of the song isn't here yet: carry on with another piece. */
  private refill(at: number, left: number) {
    const { job, loaded } = this;
    if (!job || !loaded || loaded.whole || this.fetching) return;
    // The last piece of a song has nothing after it.
    const { duration } = this.audio;
    if (left > 0 && Number.isFinite(duration) && at + left > duration - 0.5)
      return;
    this.piece(job.trackId, job.quality, job.offsetMs, at)
      .then((piece) => {
        if (piece && this.job === job && !this.loaded?.whole) this.use(piece);
      })
      .catch(() => {});
  }

  private start(position: number) {
    const { ctx, loaded, songGain, instrumentalGain } = this;
    if (!ctx || !loaded || !songGain || !instrumentalGain) return;
    const when = ctx.currentTime + 0.01;
    const { song, instrumental, offsetSec, rate } = loaded;
    const parts = (
      [
        [song, 0, 1, songGain],
        [instrumental, offsetSec, rate, instrumentalGain],
      ] as const
    ).flatMap(([part, offset, speed, to]) => {
      if (!part) return [];
      const source = ctx.createBufferSource();
      source.buffer = part.buffer;
      source.playbackRate.value = speed;
      const fade = ctx.createGain();
      fade.gain.setValueAtTime(0, when);
      fade.gain.linearRampToValueAtTime(1, when + FADE_SEC);
      source.connect(fade).connect(to);
      const from = position * speed + offset - part.at;
      // It may begin later than the song does.
      source.start(when + Math.max(0, -from), Math.max(0, from));
      return [{ source, fade }];
    });
    this.playing = { parts, zero: position - when };
  }

  private stop() {
    const now = this.ctx?.currentTime ?? 0;
    for (const { source, fade } of this.playing?.parts ?? []) {
      // Cutting a wave off halfway clicks.
      fade.gain.cancelScheduledValues(now);
      fade.gain.setValueAtTime(fade.gain.value, now);
      fade.gain.linearRampToValueAtTime(0, now + FADE_SEC);
      source.stop(now + FADE_SEC);
      source.onended = () => fade.disconnect();
    }
    this.playing = null;
  }
}
