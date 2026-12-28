"use client";

import { memo, useEffect, useMemo, useRef } from "react";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { parseSyncedLyrics, useLyrics } from "@/hooks/useLyrics";
import { useRomanizedLyrics } from "@/hooks/useRomanizedLyrics";
import { useSettings } from "@/hooks/useSettings";
import { alignRomaji, type LyricWord } from "@/lib/romaji-align";
import { cn } from "@/lib/utils";

interface Line {
  time: number;
  text: string;
  /** Romanized, when it differs from the text. */
  reading: string | null;
  /** The reading placed word by word, when the two line up. */
  words: LyricWord[] | null;
}

/** On phones the lines slip behind the header and controls, hence the long fades. */
const FADES = {
  phone:
    "linear-gradient(180deg, transparent 5rem, #000 11rem, #000 calc(100% - 15rem), transparent calc(100% - 5rem))",
  desktop:
    "linear-gradient(180deg, transparent 3.5rem, #000 9rem, #000 calc(100% - 12rem), transparent)",
};

/**
 * The line being sung is sharp and white, the others dim and drift out of focus
 * the further away they are. Readings sit under the word they belong to.
 */
export function WordLyrics({ desktop = false }: { desktop?: boolean }) {
  const fade = FADES[desktop ? "desktop" : "phone"];
  const { currentTrack, currentTime, seekTo } = useMusicPlayer();
  const { settings } = useSettings();
  const list = useRef<HTMLDivElement>(null);
  const touched = useRef(0);

  const { data } = useLyrics(currentTrack?.id);
  const hasSynced = useMemo(
    () => parseSyncedLyrics(data?.syncedLyrics).length > 0,
    [data],
  );
  const romanize = settings.autoRomanizeLyrics;
  const { data: romanizedSynced } = useRomanizedLyrics(
    currentTrack?.id,
    "synced",
    romanize && hasSynced,
    settings.romanizeLanguage,
  );
  const { data: romanizedPlain } = useRomanizedLyrics(
    currentTrack?.id,
    "plain",
    romanize && !hasSynced && !!data?.plainLyrics,
    settings.romanizeLanguage,
  );
  const alongside = settings.showRomanizationAlongside;

  const lines = useMemo<Line[]>(() => {
    const readings = new Map(
      parseSyncedLyrics(romanizedSynced ?? undefined).map((l) => [
        Math.round(l.time * 100),
        l.text,
      ]),
    );
    return parseSyncedLyrics(data?.syncedLyrics).map(({ time, text }) => {
      const found = readings.get(Math.round(time * 100));
      const reading = found && found !== text ? found : null;
      if (reading && !alongside)
        return { time, text: reading, reading: null, words: null };
      return {
        time,
        text,
        reading,
        words: reading ? alignRomaji(text, reading) : null,
      };
    });
  }, [data, romanizedSynced, alongside]);

  let active = -1;
  while (active + 1 < lines.length && lines[active + 1].time <= currentTime)
    active++;

  useEffect(() => {
    const box = list.current;
    if (!box || active < 0) return;
    // Someone reading ahead shouldn't be pulled back mid-scroll.
    if (Date.now() - touched.current < 2500) return;
    const line = box.children[active] as HTMLElement | undefined;
    const scroller = box.parentElement;
    if (!line || !scroller) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    scroller.scrollTo({
      top:
        line.offsetTop + line.offsetHeight / 2 - scroller.clientHeight * 0.36,
      behavior: calm ? "auto" : "smooth",
    });
  }, [active]);

  const scroller =
    "no-scrollbar relative h-full overflow-y-auto overscroll-contain";
  if (lines.length === 0) {
    const plain = data?.plainLyrics;
    const reading =
      romanizedPlain && romanizedPlain !== plain ? romanizedPlain : null;
    return (
      <div
        className={scroller}
        style={{ maskImage: fade, WebkitMaskImage: fade }}
      >
        <div className="whitespace-pre-wrap px-6 pb-72 pt-44 text-2xl font-bold leading-relaxed text-white/90">
          {plain
            ? reading && !alongside
              ? reading
              : plain
            : "No lyrics for this song."}
          {reading && alongside && (
            <p className="mt-8 text-base font-medium text-[var(--art-accent)]">
              {reading}
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className={scroller}
      style={{ maskImage: fade, WebkitMaskImage: fade }}
      onTouchMove={() => {
        touched.current = Date.now();
      }}
      onWheel={() => {
        touched.current = Date.now();
      }}
    >
      <div ref={list} className="relative px-6 pb-[60dvh] pt-[30dvh]">
        {lines.map((line, i) => (
          <LyricLine
            // biome-ignore lint/suspicious/noArrayIndexKey: lines never reorder, and choruses repeat both text and time
            key={i}
            line={line}
            // Before the first line nothing is sung yet, so nothing is lit.
            distance={
              active < 0
                ? Math.min(i + 1, 5)
                : Math.min(Math.abs(i - active), 5)
            }
            onSeek={seekTo}
            desktop={desktop}
          />
        ))}
      </div>
    </div>
  );
}

const LyricLine = memo(function LyricLine({
  line,
  distance,
  onSeek,
  desktop,
}: {
  line: Line;
  distance: number;
  onSeek: (seconds: number) => void;
  desktop: boolean;
}) {
  const on = distance === 0;
  return (
    <button
      type="button"
      onClick={() => onSeek(line.time)}
      aria-current={on ? "true" : undefined}
      className={cn(
        "block w-full origin-left text-left font-bold leading-[1.24] text-white outline-none transition-[opacity,transform,filter] duration-500 focus-visible:opacity-100 focus-visible:[filter:none]",
        desktop
          ? "cursor-pointer py-3.5 text-[clamp(1.75rem,2.5vw,2.75rem)] hover:!opacity-80 hover:!filter-none"
          : "py-3 text-[1.75rem]",
      )}
      style={{
        opacity: on ? 1 : distance === 1 ? 0.46 : 0.3,
        transform: on ? undefined : "scale(0.94)",
        filter: distance > 1 ? `blur(${(distance - 1) * 0.9}px)` : undefined,
      }}
    >
      {line.words ? (
        // Read out as one sentence instead of word, reading, word, reading.
        <>
          <span className="sr-only">{line.text}</span>
          <span aria-hidden="true" className="flex flex-wrap gap-x-2 gap-y-1.5">
            {line.words.map((word, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: words never reorder, and may repeat
              <span key={i} className="flex flex-col">
                <span className="whitespace-nowrap">{word.text}</span>
                <span className="min-h-4 whitespace-nowrap text-[max(0.8125rem,0.46em)] font-medium leading-[1.25] text-[var(--art-accent)]">
                  {word.reading}
                </span>
              </span>
            ))}
          </span>
        </>
      ) : (
        <>
          <span className="block break-words">{line.text}</span>
          {line.reading && (
            <span
              className={cn(
                "mt-0.5 block text-[0.8125rem] font-medium leading-snug text-[var(--art-accent)]",
              )}
            >
              {line.reading}
            </span>
          )}
        </>
      )}
    </button>
  );
});
