/**
 * Plays a song with its vocals at any volume.
 *
 * The song and its instrumental are decoded into memory and blended: the song
 * at `level` plus the instrumental at `1 - level` is exactly the music with
 * the vocals at `level`. Two streaming <audio> elements would drift apart;
 * two buffers started on the same clock can't.
 *
 * The player's own <audio> element stays in charge (position, seeking, end of
 * song, media keys). It's only muted while this makes the sound.
 */
import { alignFine } from "@/lib/sing-align";

/** Both recordings sit in memory uncompressed: about 45 MB a minute. */
export const MAX_SING_SEC = 12 * 60;
/** Further apart than this and lyrics or a seek would feel off. */
const MAX_DRIFT_SEC = 0.12;
const FADE_SEC = 0.02;

type Files = [song: ArrayBuffer, instrumental: ArrayBuffer];

async function download(url: string, signal?: AbortSignal) {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.arrayBuffer();
}

function fetchFiles(trackId: string, quality: string, signal?: AbortSignal) {
  const url = `/api/tracks/${trackId}/stream?quality=${quality}`;
  return Promise.all([
    download(url, signal),
    download(`${url}&version=instrumental`, signal),
  ]) as Promise<Files>;
}

export class SingEngine {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private songGain: GainNode | null = null;
  private instrumentalGain: GainNode | null = null;
  private loaded: {
    trackId: string;
    song: AudioBuffer;
    instrumental: AudioBuffer;
    offsetSec: number;
    rate: number;
    gain: number;
    blend: boolean;
  } | null = null;
  private playing: {
    parts: { source: AudioBufferSourceNode; fade: GainNode }[];
    /** Song position at context time 0. */
    zero: number;
  } | null = null;
  private next: { trackId: string; files: Promise<Files> } | null = null;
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

  /** Call from a tap or click, or the browser won't allow sound. */
  unlock() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.out = this.ctx.createGain();
      this.out.connect(this.ctx.destination);
      this.songGain = this.ctx.createGain();
      this.instrumentalGain = this.ctx.createGain();
      this.songGain.connect(this.out);
      this.instrumentalGain.connect(this.out);
      // Locking a phone or taking a call can suspend it.
      this.ctx.onstatechange = () => this.sync();
    }
    if (this.ctx.state !== "running") this.ctx.resume().catch(() => {});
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

  /** Resolves to whether the vocals can be set to anything but on or off. */
  async load(
    trackId: string,
    quality: string,
    offsetMs: number,
    signal: AbortSignal,
  ): Promise<boolean> {
    this.unlock();
    const ctx = this.ctx as AudioContext;
    const ready =
      this.next?.trackId === trackId
        ? await this.next.files.catch(() => null)
        : null;
    this.next = null;
    const files = ready ?? (await fetchFiles(trackId, quality, signal));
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
    this.loaded = {
      trackId,
      song,
      instrumental,
      offsetSec: fine.offset / ctx.sampleRate,
      rate: fine.rate,
      gain: fine.gain,
      blend: fine.blend,
    };
    this.applyLevel(0);
    this.sync();
    return fine.blend;
  }

  /** 0 = no vocals, 1 = the song as it is. */
  setLevel(level: number) {
    this.level = Math.min(1, Math.max(0, level));
    this.applyLevel(FADE_SEC);
  }

  /** Give the sound back to the player. */
  unload() {
    this.stop();
    this.loaded = null;
    this.audio.muted = false;
  }

  destroy() {
    this.off();
    this.unload();
    this.next = null;
    this.ctx?.close().catch(() => {});
    this.ctx = null;
  }

  private applyLevel(fade: number) {
    if (!this.ctx || !this.songGain || !this.instrumentalGain) return;
    const { blend = true, gain = 1 } = this.loaded ?? {};
    // Recordings that don't line up would sound like an echo together.
    const v = blend ? this.level : Math.round(this.level);
    const set = (p: AudioParam, x: number) =>
      fade
        ? p.setTargetAtTime(x, (this.ctx as AudioContext).currentTime, fade)
        : p.setValueAtTime(x, (this.ctx as AudioContext).currentTime);
    set(this.songGain.gain, v);
    set(this.instrumentalGain.gain, (1 - v) * gain);
  }

  /** Make what's audible match the <audio> element. Safe to call any time. */
  private sync() {
    const { ctx, loaded, audio } = this;
    if (!ctx || !this.out || !loaded) return;
    const ours = this.elementTrackId() === loaded.trackId;
    const running = ctx.state === "running";
    // With our sound suspended, the player's is better than silence.
    audio.muted = ours && running;
    this.out.gain.setTargetAtTime(audio.volume, ctx.currentTime, FADE_SEC);

    const wanted =
      ours &&
      running &&
      !audio.paused &&
      !audio.ended &&
      !audio.seeking &&
      audio.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA;
    if (!wanted) {
      this.stop();
      return;
    }
    const at = audio.currentTime;
    if (this.playing) {
      const drift = this.playing.zero + ctx.currentTime - at;
      if (Math.abs(drift) < MAX_DRIFT_SEC) return;
      this.stop();
    }
    this.start(at);
  }

  private start(position: number) {
    const { ctx, loaded, songGain, instrumentalGain } = this;
    if (!ctx || !loaded || !songGain || !instrumentalGain) return;
    const when = ctx.currentTime + 0.01;
    const parts = (
      [
        [loaded.song, 0, 1, songGain],
        [loaded.instrumental, loaded.offsetSec, loaded.rate, instrumentalGain],
      ] as const
    ).map(([buffer, offset, rate, to]) => {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = rate;
      const fade = ctx.createGain();
      fade.gain.setValueAtTime(0, when);
      fade.gain.linearRampToValueAtTime(1, when + FADE_SEC);
      source.connect(fade).connect(to);
      const from = position * rate + offset;
      // It may begin later than the song does.
      source.start(when + Math.max(0, -from), Math.max(0, from));
      return { source, fade };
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
