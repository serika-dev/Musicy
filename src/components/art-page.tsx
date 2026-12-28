"use client";

import { Check, Music2, Pause, Play, Shuffle } from "lucide-react";
import Link from "next/link";
import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import type { MenuTarget } from "@/components/context-menu/types";
import { GlassButton } from "@/components/glass-button";
import { useArtPalette } from "@/hooks/useArtPalette";
import { type ArtPalette, paletteVars } from "@/lib/art-palette";
import { artworkUrl } from "@/lib/image-url";
import { useClaimChrome } from "@/lib/page-chrome";
import { cn } from "@/lib/utils";

/**
 * A page that wears its cover: its colours, and those of the controls floating
 * over it on phones, come from the artwork.
 */
export function ArtPage({
  artwork,
  palette: fixed,
  menu,
  ambient,
  className,
  children,
}: {
  artwork: string | null | undefined;
  /** For a page with colours of its own instead of a cover. */
  palette?: ArtPalette;
  menu: MenuTarget | null;
  /** For pages that only open with a cover: the colour settles below it. */
  ambient?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const fromCover = useArtPalette(fixed ? null : artwork);
  const palette = fixed ?? fromCover;
  useClaimChrome(palette, menu, ambient);
  return (
    <div
      className={cn("art-scope", className)}
      data-art={palette ? "" : undefined}
      style={palette ? (paletteVars(palette) as CSSProperties) : undefined}
    >
      {children}
    </div>
  );
}

/** Cancels the page's own padding, so the cover reaches the screen's edges. */
const BLEED = "-mx-4 -mt-4 md:-mx-6 md:-mt-6 lg:-mx-8";
/** Tall on a phone, but never much more than half the screen. */
const ART_HEIGHT = "h-[min(130vw,52dvh)]";

/** The cover, out of focus towards its lower edge and dissolving into the page. */
export function MeltingArtwork({
  src,
  emblem,
  className,
  parallax = false,
}: {
  src: string | null | undefined;
  /** Stands in for a missing cover. */
  emblem?: ReactNode;
  className?: string;
  parallax?: boolean;
}) {
  return (
    <div aria-hidden="true" className={cn("melt overflow-hidden", className)}>
      <div className={cn("absolute inset-0", parallax && "melt-parallax")}>
        {src ? (
          <>
            {/* biome-ignore lint/performance/noImgElement: already the optimizer's URL, sized for a phone */}
            <img
              src={artworkUrl(src, 1080)}
              alt=""
              fetchPriority="high"
              className="absolute inset-0 h-full w-full object-cover"
            />
            {/* The same cover, tiny: scaled up it is already soft. */}
            {/* biome-ignore lint/performance/noImgElement: as above */}
            <img
              src={artworkUrl(src, 64)}
              alt=""
              className="melt-soft absolute inset-0 h-full w-full object-cover"
            />
          </>
        ) : (
          <div className="relative flex h-full items-center justify-center">
            <span
              className={cn(
                "absolute inset-0 bg-[linear-gradient(180deg,color-mix(in_srgb,var(--art-accent)_45%,transparent),transparent)]",
                emblem && "saturate-[2.4]",
              )}
            />
            {emblem ? (
              <span className="relative [&_svg]:size-32 [&_svg]:text-white">
                {emblem}
              </span>
            ) : (
              <Music2 className="size-20 text-white/40" />
            )}
          </div>
        )}
      </div>
      <div className="melt-wash absolute inset-0" />
    </div>
  );
}

/**
 * On desktop the header is far wider than a cover, so the sharp cover sits on
 * the right and its own colours, out of focus, carry on across the rest.
 */
export function WideArtwork({
  src,
  emblem,
}: {
  src: string | null | undefined;
  emblem?: ReactNode;
}) {
  if (!src)
    return emblem ? (
      <div
        aria-hidden="true"
        className="absolute inset-0 hidden items-center justify-end overflow-hidden bg-[radial-gradient(70%_120%_at_85%_30%,color-mix(in_srgb,var(--art-accent)_34%,var(--art-glass)),transparent)] pr-[9%] [mask-image:linear-gradient(180deg,#000_60%,transparent)] lg:flex [&_svg]:size-64 [&_svg]:text-white"
      >
        {emblem}
      </div>
    ) : null;
  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 hidden overflow-hidden [mask-image:linear-gradient(180deg,#000_66%,transparent)] lg:block"
    >
      {/* biome-ignore lint/performance/noImgElement: already the optimizer's URL */}
      <img
        src={artworkUrl(src, 64)}
        alt=""
        className="absolute inset-0 h-full w-full scale-110 object-cover opacity-55 blur-2xl [mask-image:linear-gradient(180deg,#000_30%,transparent_92%)]"
      />
      <div className="melt-wide absolute inset-y-0 right-0 w-[min(62%,46rem)]">
        {/* biome-ignore lint/performance/noImgElement: as above */}
        <img
          src={artworkUrl(src, 1080)}
          alt=""
          className="h-full w-full object-cover"
        />
      </div>
      <div className="absolute inset-0 bg-[linear-gradient(90deg,color-mix(in_srgb,var(--art-bg)_88%,transparent),color-mix(in_srgb,var(--art-bg)_70%,transparent)_45%,transparent_78%)]" />
    </div>
  );
}

interface ArtHeroProps {
  title: string;
  artwork: string | null | undefined;
  /** An icon in place of a cover, for pages that have none. */
  emblem?: ReactNode;
  /** Small outlined labels: "Single", "J-Pop". */
  tags?: (string | null | undefined | false)[];
  artist?: {
    name: ReactNode;
    imageUrl?: string | null;
    verified?: boolean;
    /** Leave out when `name` holds its own links. */
    href?: string;
  };
  subtitle?: string | null;
  /** Joined with dots: "12 Oct 2022", "1 track", "Lossless". */
  meta: (string | null | undefined | false)[];
  isPlaying?: boolean;
  canPlay?: boolean;
  /** Leave out on a page with nothing to play. */
  onPlay?: () => void;
  /** Left out for a single song: there is nothing to shuffle. */
  onShuffle?: () => void;
  /** Set where the page has no other h1. */
  heading?: boolean;
  /** Round buttons before shuffle and play. */
  actions?: ReactNode;
}

/** The top of every album, artist, playlist and mix. */
export function ArtHero({
  title,
  artwork,
  emblem,
  tags = [],
  artist,
  subtitle,
  meta,
  isPlaying = false,
  canPlay = false,
  onPlay,
  onShuffle,
  heading = false,
  actions,
}: ArtHeroProps) {
  const titleRef = useRef<HTMLDivElement>(null);
  const [titleGone, setTitleGone] = useState(false);

  // The small title takes over once the big one has left the screen.
  useEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) =>
      setTitleGone(!entry.isIntersecting && entry.boundingClientRect.top < 0),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const Title = heading ? "h1" : "p";
  const shownTags = tags.filter((t): t is string => !!t);
  const artistRow = artist && (
    <>
      <span className="relative flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/10 text-[0.6875rem] font-bold">
        {artist.imageUrl ? (
          // biome-ignore lint/performance/noImgElement: already the optimizer's URL
          <img
            src={artworkUrl(artist.imageUrl, 64)}
            alt=""
            className="h-full w-full object-cover"
          />
        ) : (
          <Music2 className="size-3.5" />
        )}
      </span>
      <span className="min-w-0 truncate">{artist.name}</span>
      {artist.verified && (
        <Check
          className="size-4 shrink-0"
          strokeWidth={3}
          aria-label="Verified artist"
        />
      )}
    </>
  );
  const artistClass =
    "flex min-h-11 w-fit max-w-full lg:max-w-[60%] items-center gap-2 text-[0.9375rem] lg:text-base font-semibold text-[var(--art-accent)]";

  const playButton = (className: string, hidden = false) =>
    onPlay && (
      <GlassButton
        filled
        onClick={onPlay}
        disabled={!canPlay}
        tabIndex={hidden ? -1 : undefined}
        aria-label={isPlaying ? "Pause" : `Play ${title}`}
        className={className}
      >
        {isPlaying ? (
          <Pause className="fill-current" />
        ) : (
          <Play className="ml-1 fill-current" />
        )}
      </GlassButton>
    );

  return (
    <>
      {/* The small title that takes over. It takes no space of its own. */}
      <div
        aria-hidden={!titleGone}
        className={cn(
          "pointer-events-none z-30 !my-0 transition-opacity duration-200 max-lg:fixed max-lg:inset-x-0 max-lg:top-0 lg:sticky lg:top-0 lg:-mx-8 lg:h-0",
          titleGone ? "opacity-100" : "invisible opacity-0",
        )}
      >
        <div className="flex items-center gap-4 text-white max-lg:justify-center max-lg:bg-[linear-gradient(180deg,var(--art-bg)_60%,transparent)] max-lg:px-28 max-lg:pb-7 max-lg:pt-[max(1rem,env(safe-area-inset-top))] lg:pointer-events-auto lg:h-16 lg:bg-[var(--art-bg)] lg:px-8 lg:shadow-[0_1px_0_rgb(255_255_255/0.08)]">
          {playButton("hidden size-11 lg:flex [&_svg]:size-5", !titleGone)}
          <p className="truncate text-base font-semibold lg:text-xl lg:font-bold">
            {title}
          </p>
        </div>
      </div>

      <div className={cn("relative", BLEED)}>
        <MeltingArtwork
          src={artwork}
          emblem={emblem}
          parallax
          className={cn("absolute inset-x-0 top-0 lg:hidden", ART_HEIGHT)}
        />
        <WideArtwork src={artwork} emblem={emblem} />

        <div className="relative px-4 pt-[calc(min(130vw,52dvh)-5.75rem)] md:px-6 lg:flex lg:min-h-[clamp(22rem,52dvh,34rem)] lg:flex-col lg:justify-end lg:px-8 lg:pt-20">
          <div ref={titleRef} className="lg:max-w-[min(64%,60rem)]">
            <Title
              aria-hidden={heading ? undefined : true}
              className={cn(
                "text-art line-clamp-3 w-fit max-w-full break-words pb-1 font-black leading-[1.08] tracking-tight",
                title.length > 22
                  ? "text-[1.75rem] lg:text-[clamp(2.25rem,3.4vw,3.75rem)]"
                  : "text-4xl lg:text-[clamp(3rem,5.6vw,6rem)]",
              )}
            >
              {title}
            </Title>
          </div>
          {shownTags.length > 0 && (
            <ul
              className="mt-1.5 flex flex-wrap gap-1.5 lg:mt-3"
              aria-label="Tags"
            >
              {shownTags.map((tag) => (
                <li
                  key={tag}
                  className="rounded-full border border-[color-mix(in_srgb,var(--art-soft)_50%,transparent)] bg-black/15 px-2.5 py-0.5 text-xs font-medium text-[var(--art-soft)]"
                >
                  {tag}
                </li>
              ))}
            </ul>
          )}
          {artist &&
            (artist.href ? (
              <Link
                href={artist.href}
                className={cn(artistClass, "hover:underline")}
              >
                {artistRow}
              </Link>
            ) : (
              <div className={artistClass}>{artistRow}</div>
            ))}
          {subtitle && (
            <p className="mt-1.5 line-clamp-2 text-sm text-white/85 lg:max-w-[min(56%,44rem)] lg:text-[0.9375rem]">
              {subtitle}
            </p>
          )}
          <p className="mt-0.5 text-[0.8125rem] font-medium text-[var(--art-soft)] lg:mt-1 lg:text-sm">
            {meta.filter(Boolean).join(" · ")}
          </p>

          {/* Desktop puts play first, where the eye lands; phones put it under
              the right thumb. */}
          <div className="mt-3.5 flex items-center gap-2.5 lg:mt-6 lg:gap-3">
            {actions}
            {onShuffle && (
              <button
                type="button"
                onClick={onShuffle}
                disabled={!canPlay}
                aria-label="Shuffle play"
                title="Shuffle play"
                className="springy ml-auto flex size-12 cursor-pointer items-center justify-center rounded-full text-[var(--art-accent)] outline-none transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white disabled:opacity-45 lg:-order-1 lg:ml-0"
              >
                <Shuffle className="size-6" />
              </button>
            )}
            {playButton(
              cn(
                "size-[4.125rem] lg:-order-2 [&_svg]:size-8",
                !onShuffle && "ml-auto lg:ml-0",
              ),
            )}
          </div>
          <div className="mt-4 h-px bg-[color-mix(in_srgb,var(--art-soft)_45%,transparent)] lg:mt-6" />
        </div>
      </div>
    </>
  );
}

/** Holds the hero's shape while the page loads. */
export function ArtHeroSkeleton() {
  return (
    <div className={cn("animate-pulse", BLEED)} aria-hidden="true">
      <div
        className={cn(
          "melt bg-muted lg:h-[clamp(18rem,40dvh,28rem)]",
          ART_HEIGHT,
        )}
      />
      <div className="-mt-20 space-y-3 px-4 md:px-6 lg:px-8">
        <div className="h-9 w-2/3 rounded-lg bg-white/15" />
        <div className="h-5 w-1/3 rounded bg-white/10" />
        <div className="h-16" />
      </div>
    </div>
  );
}

const LOSSLESS = new Set(["flac", "alac", "wav", "wave", "aiff", "aif"]);

/** "Lossless" when every song is. */
export function losslessLabel(
  tracks: { format?: string | null }[],
): string | null {
  const all =
    tracks.length > 0 &&
    tracks.every((t) =>
      LOSSLESS.has(
        (t.format ?? "")
          .toLowerCase()
          .replace(/^audio\//, "")
          .replace(/^x-/, ""),
      ),
    );
  return all ? "Lossless" : null;
}
