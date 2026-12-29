"use client";

import {
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { useSettings } from "@/hooks/useSettings";
import {
  advanceCards,
  type DeckCard,
  type DeckSongs,
  dealCards,
  resist,
  spring,
  swipeDirection,
} from "@/lib/track-deck";
import { cn } from "@/lib/utils";
import type { Track } from "@/types/track";

export type SongCard = DeckCard<Track>;

/** Dragging up or down, which each player uses for something of its own. */
export interface VerticalDrag {
  accepts: (upwards: boolean) => boolean;
  move: (pixels: number) => void;
  /** `speed` in pixels a second, downwards positive. */
  end: (pixels: number, speed: number) => void;
}

/**
 * Swiping through songs. The songs either side follow the finger, and every
 * other change of song (a button, a song that ends) slides the same way.
 *
 * Positions are written straight to the page as `--at`, so a swipe never waits
 * for React. Cards and position change in one go: when a song becomes current,
 * its card moves a place and `--at` by exactly one, and nothing jumps.
 */
export function useTrackDeck(vertical?: VerticalDrag) {
  const player = useMusicPlayer();
  const { currentTrack, queue, currentIndex, repeatMode, playbackContext } =
    player;
  const { settings } = useSettings();

  const loops =
    repeatMode === "playlist" ||
    playbackContext?.type === "playlist" ||
    playbackContext?.type === "album";
  const several = queue.length > 1;
  const next =
    queue[currentIndex + 1] ?? (loops && several ? queue[0] : undefined);
  const previous =
    queue[currentIndex - 1] ??
    (repeatMode === "playlist" && several
      ? queue[queue.length - 1]
      : undefined);

  const songs = useRef<DeckSongs<Track> | null>(null);
  const [cards, setCards] = useState<SongCard[]>(() =>
    currentTrack
      ? dealCards([], { current: currentTrack, previous, next })
      : [],
  );
  const latest = useRef(cards);
  const show = useCallback((now: SongCard[]) => {
    latest.current = now;
    setCards(now);
  }, []);

  const motion = useRef({
    at: 0,
    speed: 0,
    frame: 0,
    held: false,
    pull: 0,
    expected: 0 as 0 | 1 | -1,
    wait: 0,
  });
  const layers = useRef(new Set<HTMLElement>());
  const paint = useCallback(() => {
    for (const layer of layers.current) {
      layer.style.setProperty("--at", String(motion.current.at));
    }
  }, []);
  const layer = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    layers.current.add(el);
    el.style.setProperty("--at", String(motion.current.at));
    return () => {
      layers.current.delete(el);
    };
  }, []);

  const calm = useRef(false);
  calm.current =
    settings?.reducedMotion === true ||
    (typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  const settle = useCallback(() => {
    const m = motion.current;
    m.at = 0;
    m.speed = 0;
    m.frame = 0;
    paint();
    if (songs.current) show(dealCards(latest.current, songs.current));
  }, [paint, show]);

  const glide = useCallback(
    (target: number, then: () => void) => {
      const m = motion.current;
      cancelAnimationFrame(m.frame);
      window.clearTimeout(m.wait);
      const arrive = () => {
        m.at = target;
        m.speed = 0;
        m.frame = 0;
        paint();
        then();
      };
      if (calm.current) return arrive();
      let before = performance.now();
      const step = (now: number) => {
        const s = spring(
          m.at,
          m.speed,
          target,
          Math.max(0, now - before) / 1000,
        );
        before = now;
        m.at = s.at;
        m.speed = s.speed;
        paint();
        if (s.done) arrive();
        else m.frame = requestAnimationFrame(step);
      };
      m.frame = requestAnimationFrame(step);
    },
    [paint],
  );

  const place = useRef(currentIndex);
  useLayoutEffect(() => {
    const m = motion.current;
    const middle = latest.current.find((c) => c.slot === 0);
    const from = place.current;
    place.current = currentIndex;
    if (!currentTrack) {
      songs.current = null;
      if (latest.current.length) show([]);
      return;
    }
    const now = { current: currentTrack, previous, next };
    songs.current = now;
    if (!middle) return show(dealCards(latest.current, now));
    const moved =
      middle.track.id !== currentTrack.id ||
      (m.expected !== 0 && from !== currentIndex);
    if (!moved) {
      const same =
        latest.current.find((c) => c.slot === 1)?.track.id === next?.id &&
        latest.current.find((c) => c.slot === -1)?.track.id === previous?.id;
      if (!same && !m.held && !m.frame) show(dealCards(latest.current, now));
      return;
    }
    const beside = (slot: number) =>
      latest.current.find((c) => c.slot === slot)?.track.id === currentTrack.id;
    const direction =
      m.expected ||
      (beside(1) ? 1 : beside(-1) ? -1 : currentIndex < from ? -1 : 1);
    m.expected = 0;
    show(advanceCards(latest.current, now, direction));
    m.at += direction;
    m.pull += direction;
    paint();
    if (!m.held) glide(0, settle);
  }, [currentTrack, currentIndex, previous, next, show, paint, glide, settle]);

  useEffect(() => {
    const m = motion.current;
    return () => {
      cancelAnimationFrame(m.frame);
      window.clearTimeout(m.wait);
    };
  }, []);

  // -- the finger --

  const touch = useRef<{
    id: number;
    x: number;
    y: number;
    width: number;
    axis: "x" | "y" | null;
    last: number;
    trail: { t: number; x: number; y: number }[];
  } | null>(null);
  const swiped = useRef(false);

  const onPointerDown = (e: PointerEvent<HTMLElement>) => {
    swiped.current = false;
    if (!e.isPrimary || e.button !== 0) return;
    // The seek bar and its like move under the finger themselves.
    if ((e.target as Element).closest('[role="slider"], [data-no-swipe]'))
      return;
    touch.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      width: e.currentTarget.clientWidth || 1,
      axis: null,
      last: e.clientX,
      trail: [],
    };
  };

  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    const t = touch.current;
    if (!t || t.id !== e.pointerId) return;
    const dx = e.clientX - t.x;
    const dy = e.clientY - t.y;
    const m = motion.current;
    if (!t.axis) {
      if (Math.hypot(dx, dy) < 9) return;
      t.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      if (t.axis === "y" && !vertical?.accepts(dy < 0)) {
        touch.current = null;
        return;
      }
      // From here on the finger is ours, and what it pressed isn't clicked.
      swiped.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      t.x = e.clientX;
      t.y = e.clientY;
      t.last = e.clientX;
      if (t.axis === "x") {
        cancelAnimationFrame(m.frame);
        window.clearTimeout(m.wait);
        m.frame = 0;
        m.held = true;
        m.pull = m.at;
      }
    }
    t.trail.push({ t: e.timeStamp, x: e.clientX, y: e.clientY });
    while (t.trail.length > 2 && e.timeStamp - t.trail[0].t > 90)
      t.trail.shift();
    if (t.axis === "y") {
      vertical?.move(e.clientY - t.y);
      return;
    }
    m.pull += (e.clientX - t.last) / t.width;
    t.last = e.clientX;
    const empty = !latest.current.some((c) => c.slot === (m.pull < 0 ? 1 : -1));
    m.at = empty ? resist(m.pull) : Math.max(-1, Math.min(1, m.pull));
    paint();
  };

  const onPointerEnd = (e: PointerEvent<HTMLElement>) => {
    const t = touch.current;
    touch.current = null;
    if (!t?.axis || t.id !== e.pointerId) return;
    // Only the click that ends this very swipe is void. One from a keyboard or a
    // screen reader comes later, and counts.
    window.setTimeout(() => {
      swiped.current = false;
    }, 80);
    const first = t.trail[0];
    // A finger that rested before letting go isn't moving any more.
    const time = first ? (e.timeStamp - first.t) / 1000 : 0;
    const lost = e.type === "pointercancel";
    const speed = (from: number, to: number) =>
      lost || time < 0.008 ? 0 : (to - from) / time;
    if (t.axis === "y") {
      vertical?.end(
        lost ? 0 : e.clientY - t.y,
        speed(first?.y ?? 0, e.clientY),
      );
      return;
    }
    const m = motion.current;
    m.held = false;
    m.speed = speed(first?.x ?? 0, e.clientX) / t.width;
    const direction = lost ? 0 : swipeDirection(m.at, m.speed);
    const there = latest.current.some((c) => c.slot === direction);
    if (!direction || !there) {
      glide(0, settle);
      // The end of a queue still leads somewhere: to songs that are yet to be found.
      const last = !latest.current.some((c) => c.slot === 1);
      if (last && !lost && (direction === 1 || m.pull < -0.3))
        player.nextTrack();
      return;
    }
    m.expected = direction;
    // Keeps moving while the player changes song. If it never does, for
    // instance because the other device is gone, the old song comes back.
    glide(-direction, () => {
      m.wait = window.setTimeout(() => {
        m.expected = 0;
        glide(0, settle);
      }, 1500);
    });
    if (direction === 1) player.nextTrack();
    else player.previousTrack();
  };

  const gestures = {
    onPointerDown,
    onPointerMove,
    onPointerUp: onPointerEnd,
    onPointerCancel: onPointerEnd,
    onClickCapture: (e: MouseEvent) => {
      if (!swiped.current) return;
      swiped.current = false;
      e.preventDefault();
      e.stopPropagation();
    },
    onDragStart: (e: { preventDefault: () => void }) => e.preventDefault(),
  };

  return { cards, layer, gestures };
}

/** Draws every song in the deck in its own place. */
export function DeckLayer({
  deck,
  children,
  className,
  look = "slide",
}: {
  deck: Pick<ReturnType<typeof useTrackDeck>, "cards" | "layer">;
  children: (card: SongCard) => ReactNode;
  className?: string;
  /** "fade" also fades songs as they leave; "blend" only dissolves them. */
  look?: "slide" | "fade" | "blend";
}) {
  return (
    <div ref={deck.layer} className={cn("deck", className)} data-look={look}>
      {deck.cards.map((card) => (
        <div
          key={card.id}
          className="deck-card"
          style={{ "--slot": card.slot } as CSSProperties}
          // Only the playing song exists for a screen reader or the keyboard.
          inert={card.slot !== 0}
        >
          {children(card)}
        </div>
      ))}
    </div>
  );
}
