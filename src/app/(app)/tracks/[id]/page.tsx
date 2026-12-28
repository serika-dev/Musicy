"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronRight, MoreHorizontal, Music, Share } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { type ReactNode, useMemo, useState } from "react";
import {
  ArtHero,
  ArtHeroSkeleton,
  ArtPage,
  losslessLabel,
} from "@/components/art-page";
import { useContextMenu } from "@/components/context-menu/context-menu-provider";
import { DownloadButton } from "@/components/download-button";
import { GlassButton } from "@/components/glass-button";
import { ShareMenu } from "@/components/share-menu";
import { ArtistCredits } from "@/components/shared/artist-credits";
import { EmptyState } from "@/components/shared/empty-state";
import { LikeButton } from "@/components/shared/like-button";
import { TrackListItem } from "@/components/track-list-item";
import { Button } from "@/components/ui/button";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { parseSyncedLyrics, useLyrics } from "@/hooks/useLyrics";
import type { ArtistCredit } from "@/lib/artist-credits";
import { artworkUrl } from "@/lib/image-url";
import { cn, formatDuration } from "@/lib/utils";
import type { Track } from "@/types/track";

type TrackDetails = Track & {
  playCount: number;
  createdAt: string;
  genre?: string | null;
  bitRate?: number | null;
  sampleRate?: number | null;
  credits?: ArtistCredit[];
  album?: {
    id: string;
    title: string;
    coverImageUrl?: string | null;
    releaseDate?: string | null;
  } | null;
};

function useJson<T>(key: string, url: string | null) {
  return useQuery<T>({
    queryKey: [key, url],
    queryFn: async () => {
      const response = await fetch(url as string);
      if (!response.ok) throw new Error(`${url} answered ${response.status}`);
      return response.json();
    },
    enabled: !!url,
  });
}

/** Lines shown before "Show all": enough to recognise the song by. */
const PREVIEW_LINES = 10;

export default function TrackPage() {
  const { id } = useParams<{ id: string }>();
  const {
    data: track,
    isLoading,
    error,
  } = useJson<TrackDetails>("track", id ? `/api/tracks/${id}` : null);
  const albumId = track?.album?.id;
  const { data: album } = useJson<{ tracks: Track[] }>(
    "album",
    albumId ? `/api/albums/${albumId}` : null,
  );
  const artistId = track?.artist.id;
  const { data: artist } = useJson<{ imageUrl?: string; tracks?: Track[] }>(
    "artist",
    artistId ? `/api/artists/${artistId}` : null,
  );
  const { playTrack, isCurrentTrack, isPlaying, togglePlayPause } =
    useMusicPlayer();
  const { openMenu } = useContextMenu();

  if (isLoading) return <ArtHeroSkeleton />;

  if (error || !track) {
    return (
      <EmptyState
        icon={<Music />}
        title="Song not found"
        description="This song doesn't exist or is not available."
        action={<Button onClick={() => window.history.back()}>Go back</Button>}
      />
    );
  }

  const current = isCurrentTrack(track.id);
  const cover = track.coverImageUrl ?? track.album?.coverImageUrl;
  const released = track.album?.releaseDate
    ? new Date(track.album.releaseDate)
    : null;
  const lead = track.credits?.[0]?.artist;
  const alone = (track.credits?.length ?? 0) <= 1;

  // The rest of the album first; a single leads on to the artist's other songs.
  const fromAlbum = (album?.tracks ?? []).filter((t) => t.id !== track.id);
  const fromArtist = (artist?.tracks ?? []).filter((t) => t.id !== track.id);
  const more = (fromAlbum.length > 0 ? fromAlbum : fromArtist).slice(0, 6);
  const moreFrom =
    fromAlbum.length > 0
      ? {
          title: `More from ${track.album?.title}`,
          href: `/albums/${track.album?.id}`,
        }
      : {
          title: `More from ${track.artist.name}`,
          href: `/artists/${track.artist.id}`,
        };

  const details: [string, ReactNode][] = [
    ["Artist", <ArtistCredits key="artist" source={track} />],
    ["Format", track.format],
    [
      "Quality",
      [
        track.bitRate && `${readableBitRate(track.bitRate)} kbps`,
        track.sampleRate && `${track.sampleRate / 1000} kHz`,
      ]
        .filter(Boolean)
        .join(" · "),
    ],
    ["Genre", track.genre],
    ["Added", longDate(new Date(track.createdAt))],
  ];

  return (
    <ArtPage
      artwork={cover}
      menu={{ kind: "track", id: track.id, track }}
      className="space-y-6"
    >
      <ArtHero
        title={track.title}
        artwork={cover}
        tags={["Song", track.genre]}
        artist={{
          name: alone ? track.artist.name : <ArtistCredits source={track} />,
          imageUrl: lead?.imageUrl ?? artist?.imageUrl,
          verified: alone && track.artist.verified,
          href: alone ? `/artists/${track.artist.id}` : undefined,
        }}
        meta={[
          released && longDate(released),
          formatDuration(track.duration),
          `${track.playCount.toLocaleString()} ${track.playCount === 1 ? "play" : "plays"}`,
          losslessLabel([track]),
        ]}
        isPlaying={current && isPlaying}
        canPlay
        onPlay={() => (current ? togglePlayPause() : playTrack(track))}
        actions={
          <>
            <LikeButton
              trackId={track.id}
              size="md"
              tone="onDark"
              className="glass-control size-12 rounded-full"
            />
            <DownloadButton
              track={track}
              className="glass-control size-12 rounded-full text-[var(--art-accent)]"
            />
            <ShareMenu
              title={track.title}
              url={`/tracks/${track.id}`}
              id={track.id}
              type="track"
              trigger={
                <GlassButton aria-label="Share">
                  <Share />
                </GlassButton>
              }
            />
            {/* On phones "more" is one of the floating controls. */}
            <GlassButton
              aria-label="More options"
              className="hidden lg:flex"
              onClick={(e) =>
                openMenu(e, { kind: "track", id: track.id, track })
              }
            >
              <MoreHorizontal />
            </GlassButton>
          </>
        }
      />

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:gap-14">
        <div className="min-w-0 space-y-10">
          <SongLyrics trackId={track.id} />
          {more.length > 0 && (
            <section aria-labelledby="more-heading">
              <SectionLink
                id="more-heading"
                href={moreFrom.href}
                title={moreFrom.title}
              />
              <div className="mt-2">
                {more.map((t) => (
                  <TrackListItem
                    key={t.id}
                    track={t}
                    isCurrentTrack={isCurrentTrack(t.id)}
                    isPlaying={isCurrentTrack(t.id) && isPlaying}
                    onPlay={() => playTrack(t, more)}
                    showAlbum={false}
                    showAddButton
                  />
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="space-y-8">
          {track.album && (
            <Link
              href={`/albums/${track.album.id}`}
              className="group flex items-center gap-4 rounded-2xl bg-white/[0.07] p-3 outline-none transition-colors hover:bg-white/[0.12] focus-visible:ring-2 focus-visible:ring-white"
            >
              <span className="flex size-[4.5rem] shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white/10">
                {track.album.coverImageUrl ? (
                  // biome-ignore lint/performance/noImgElement: already the optimizer's URL
                  <img
                    src={artworkUrl(track.album.coverImageUrl, 256)}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Music className="size-6 text-white/50" />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[0.8125rem] font-medium text-[var(--art-soft)]">
                  From the album
                </span>
                <span className="line-clamp-2 font-semibold text-white">
                  {track.album.title}
                </span>
              </span>
              <ChevronRight className="size-5 shrink-0 text-[var(--art-soft)] transition-transform group-hover:translate-x-0.5" />
            </Link>
          )}
          <section aria-labelledby="details-heading">
            <h2 id="details-heading" className="text-xl font-bold text-white">
              Details
            </h2>
            <dl className="mt-3 divide-y divide-white/10 text-[0.9375rem]">
              {details
                .filter(([, value]) => value)
                .map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-6 py-3">
                    <dt className="shrink-0 text-[var(--art-soft)]">{label}</dt>
                    <dd className="min-w-0 text-right font-medium text-white">
                      {value}
                    </dd>
                  </div>
                ))}
            </dl>
          </section>
        </aside>
      </div>
    </ArtPage>
  );
}

/**
 * The words, on the page itself. While this song plays, the line being sung
 * lights up and tapping one jumps there.
 */
function SongLyrics({ trackId }: { trackId: string }) {
  const { data } = useLyrics(trackId);
  const { currentTime, seekTo, isCurrentTrack } = useMusicPlayer();
  const [all, setAll] = useState(false);
  const synced = useMemo(
    () => parseSyncedLyrics(data?.syncedLyrics).filter((l) => l.text.trim()),
    [data],
  );
  const plain = useMemo(
    () => (data?.plainLyrics ?? "").split("\n").map((text) => text.trim()),
    [data],
  );

  const timed = synced.length > 0;
  const total = timed ? synced.length : plain.length;
  if (!timed && !data?.plainLyrics) return null;

  const live = timed && isCurrentTrack(trackId);
  let active = -1;
  if (live) {
    while (active + 1 < synced.length && synced[active + 1].time <= currentTime)
      active++;
  }
  // The preview moves along, so the line being sung is always one of those shown.
  const start = all
    ? 0
    : Math.max(0, Math.min(active - 2, total - PREVIEW_LINES));
  const end = all ? total : start + PREVIEW_LINES;
  const lineClass =
    "block w-full break-words py-1 text-left text-xl font-bold leading-snug lg:text-2xl";

  return (
    <section aria-labelledby="lyrics-heading">
      <h2 id="lyrics-heading" className="text-xl font-bold text-white">
        Lyrics
      </h2>
      <div
        className="mt-3"
        style={
          !all && total > PREVIEW_LINES
            ? { maskImage: "linear-gradient(180deg, #000 62%, transparent)" }
            : undefined
        }
      >
        {timed
          ? synced.slice(start, end).map((line, i) => {
              const at = start + i;
              return (
                <button
                  // Choruses repeat both words and times; the place never does.
                  key={at}
                  type="button"
                  disabled={!live}
                  onClick={() => seekTo(line.time)}
                  aria-current={at === active ? "true" : undefined}
                  className={cn(
                    lineClass,
                    "rounded-md outline-none transition-opacity duration-300 focus-visible:ring-2 focus-visible:ring-white",
                    live
                      ? cn(
                          "cursor-pointer hover:opacity-90",
                          at === active
                            ? "text-white"
                            : "text-white opacity-45",
                        )
                      : "text-white/85",
                  )}
                >
                  {line.text}
                </button>
              );
            })
          : plain.slice(0, end).map((text, i) => (
              <p
                // biome-ignore lint/suspicious/noArrayIndexKey: lines never reorder, and choruses repeat
                key={i}
                className={cn(lineClass, "min-h-4 text-white/85")}
              >
                {text}
              </p>
            ))}
      </div>
      {total > PREVIEW_LINES && (
        <button
          type="button"
          onClick={() => setAll(!all)}
          aria-expanded={all}
          className="springy mt-3 min-h-11 cursor-pointer rounded-full bg-white/10 px-5 text-sm font-semibold text-white outline-none transition-colors hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white"
        >
          {all ? "Show less" : "Show all lyrics"}
        </button>
      )}
    </section>
  );
}

function SectionLink({
  id,
  href,
  title,
}: {
  id: string;
  href: string;
  title: string;
}) {
  return (
    <h2 id={id} className="text-xl font-bold text-white">
      <Link
        href={href}
        className="group inline-flex min-h-11 max-w-full items-center gap-1 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-white"
      >
        <span className="truncate">{title}</span>
        <ChevronRight className="size-5 shrink-0 text-[var(--art-soft)] transition-transform group-hover:translate-x-0.5" />
      </Link>
    </h2>
  );
}

/** Stored in bits per second for most songs, in thousands of them for some. */
function readableBitRate(rate: number): number {
  return Math.round(rate > 10_000 ? rate / 1000 : rate);
}

function longDate(date: Date): string {
  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
