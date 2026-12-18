"use client";

import {
  Compass,
  Disc3,
  Heart,
  Library,
  ListMusic,
  Mic,
  Mic2,
  Sparkles,
} from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { useContextMenu } from "@/components/context-menu/context-menu-provider";
import {
  QuickAccess,
  type QuickAccessItem,
  QuickAccessSkeleton,
} from "@/components/quick-access";
import { useArtworkColor } from "@/hooks/useArtworkColor";
import { useDailyMixes } from "@/hooks/useDailyMixes";
import { usePlaylists } from "@/hooks/usePlaylist";
import { usePodcastLibrary } from "@/hooks/usePodcasts";
import { useSavedAlbums } from "@/hooks/useSavedAlbums";
import type { useUserFeed } from "@/hooks/useUserFeed";
import { artworkUrl } from "@/lib/image-url";
import { type HomeFilter, HomeFilterChips } from "./filter-chips";
import { useHomePlayback } from "./use-home-playback";

type Feed = ReturnType<typeof useUserFeed>["data"];

const QUICK_COUNT = 8;

/** Where a brand-new listener (nothing played yet) can start. */
const SHORTCUTS: QuickAccessItem[] = [
  {
    key: "nav:new",
    title: "New releases",
    href: "/albums",
    icon: Sparkles,
    gradient: "from-emerald-600 to-emerald-800",
  },
  {
    key: "nav:library",
    title: "Your Library",
    href: "/library",
    icon: Library,
    gradient: "from-blue-600 to-blue-800",
  },
  {
    key: "nav:artists",
    title: "Artists",
    href: "/artists",
    icon: Mic2,
    gradient: "from-purple-600 to-purple-800",
  },
  {
    key: "nav:albums",
    title: "Albums",
    href: "/albums",
    icon: Disc3,
    gradient: "from-amber-600 to-amber-800",
  },
  {
    key: "nav:playlists",
    title: "Playlists",
    href: "/playlists",
    icon: ListMusic,
    gradient: "from-sky-600 to-sky-800",
  },
  {
    key: "nav:podcasts",
    title: "Podcasts",
    href: "/podcasts",
    icon: Mic,
    gradient: "from-teal-600 to-teal-800",
  },
  {
    key: "nav:browse",
    title: "Browse",
    href: "/search",
    icon: Compass,
    gradient: "from-rose-600 to-rose-800",
  },
];

// The hour, read on the client only (the server's clock and timezone differ),
// and re-read every minute so the greeting turns over on its own.
const subscribeHour = (cb: () => void) => {
  const t = setInterval(cb, 60_000);
  return () => clearInterval(t);
};
const getHour = () => new Date().getHours();
const getServerHour = () => null;

function greetingFor(hour: number): string {
  if (hour < 5) return "Good night";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

/** Interleave lists: one from each in turn, so no one kind owns the grid. */
function roundRobin<T>(lists: T[][]): T[] {
  const out: T[] = [];
  const longest = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < longest; i++) {
    for (const list of lists) if (i < list.length) out.push(list[i]);
  }
  return out;
}

interface HomeHeaderProps {
  name?: string | null;
  filter: HomeFilter;
  onFilterChange: (filter: HomeFilter) => void;
  feed: Feed;
  feedLoading: boolean;
}

/**
 * Top of the signed-in home: filter chips, the greeting and the quick-access
 * grid, over a wash tinted from the hovered (or first) tile's artwork.
 */
export function HomeHeader({
  name,
  filter,
  onFilterChange,
  feed,
  feedLoading,
}: HomeHeaderProps) {
  const hour = useSyncExternalStore(subscribeHour, getHour, getServerHour);
  const firstName = name?.split(" ")[0] || "there";
  const greeting = hour === null ? null : `${greetingFor(hour)}, ${firstName}`;

  const { openMenu } = useContextMenu();
  const playback = useHomePlayback();
  const { data: playlistsData, isLoading: playlistsLoading } = usePlaylists(
    true,
    50,
    0,
  );
  const { data: mixes, isLoading: mixesLoading } = useDailyMixes();
  const { data: savedData, isLoading: savedLoading } = useSavedAlbums(true);
  const { data: podcastLibrary, isLoading: podcastsLoading } =
    usePodcastLibrary();

  const [hoverArt, setHoverArt] = useState<string | null>(null);

  const musicReady =
    !feedLoading && !playlistsLoading && !mixesLoading && !savedLoading;
  const ready = filter === "podcasts" ? !podcastsLoading : musicReady;

  let items: QuickAccessItem[] = [];
  if (filter === "podcasts") {
    items = (podcastLibrary?.subscriptions ?? [])
      .slice(0, QUICK_COUNT)
      .map((p) => ({
        key: `podcast:${p.id}`,
        href: `/podcasts/${p.id}`,
        title: p.title,
        imageUrl: p.imageUrl,
        icon: Mic,
        gradient: "from-teal-600 to-teal-800",
      }));
  } else if (musicReady) {
    const liked: QuickAccessItem = {
      key: "special:liked",
      href: "/liked-songs",
      title: "Liked Songs",
      icon: Heart,
      gradient: "from-indigo-600 via-violet-500 to-fuchsia-300",
      onPlay: playback.playLiked,
    };

    const recentAlbums: QuickAccessItem[] = (
      feed?.recentlyPlayedItems ?? []
    ).flatMap((item) => {
      if (item.type !== "album") return [];
      const { album } = item;
      const playing = playback.isPlayingContext("album", album.id);
      return [
        {
          key: `album:${album.id}`,
          href: `/albums/${album.id}`,
          title: album.title,
          imageUrl: album.coverImageUrl,
          playing,
          onPlay: () =>
            playing
              ? playback.togglePlayPause()
              : playback.playAlbum(album.id, item.lastTrackId),
          onContextMenu: (e: React.MouseEvent) =>
            openMenu(
              e,
              { kind: "album", id: album.id },
              { recentKey: `album:${album.id}` },
            ),
        },
      ];
    });

    const playlists: QuickAccessItem[] = (playlistsData?.playlists ?? [])
      .slice(0, 4)
      .map((p) => {
        const playing = playback.isPlayingContext("playlist", p.id);
        return {
          key: `playlist:${p.id}`,
          href: `/playlists/${p.id}`,
          title: p.name,
          imageUrl: p.coverImageUrl,
          icon: ListMusic,
          gradient: "from-sky-600 to-sky-800",
          playing,
          onPlay:
            (p._count?.tracks ?? 0) > 0
              ? () =>
                  playing
                    ? playback.togglePlayPause()
                    : playback.playPlaylist(p.id, p.name)
              : undefined,
        };
      });

    const dailyMixes: QuickAccessItem[] = (mixes ?? [])
      .slice(0, 2)
      .map((mix) => {
        const playing = playback.isPlayingContext("daily-mix", mix.id);
        return {
          key: `mix:${mix.id}`,
          href: `/daily-mixes/${mix.id}`,
          title: mix.name,
          imageUrl: mix.coverImageUrl,
          icon: ListMusic,
          gradient: "from-fuchsia-600 to-purple-800",
          playing,
          onPlay: () =>
            playing ? playback.togglePlayPause() : playback.playMix(mix),
        };
      });

    const savedAlbums: QuickAccessItem[] = (savedData?.albums ?? []).map(
      (album) => {
        const playing = playback.isPlayingContext("album", album.id);
        return {
          key: `album:${album.id}`,
          href: `/albums/${album.id}`,
          title: album.title,
          imageUrl: album.coverImageUrl,
          playing,
          onPlay: () =>
            playing ? playback.togglePlayPause() : playback.playAlbum(album.id),
        };
      },
    );

    const seen = new Set<string>();
    for (const item of [
      liked,
      ...roundRobin([recentAlbums, playlists, dailyMixes]),
      ...savedAlbums,
      ...SHORTCUTS,
    ]) {
      if (items.length >= QUICK_COUNT) break;
      if (seen.has(item.key)) continue;
      seen.add(item.key);
      items.push(item);
    }
  }
  // Keep rows full: an odd tile out looks like a gap in a two-column grid.
  if (items.length > 2 && items.length % 2 === 1) items = items.slice(0, -1);

  const firstArt = items.find((i) => i.imageUrl)?.imageUrl ?? null;
  // A small same-origin copy: quick to read, and no CORS trouble.
  const tint = useArtworkColor(artworkUrl(hoverArt ?? firstArt, 64));

  return (
    <header className="relative space-y-4 md:space-y-5">
      {/* Artwork wash behind the header; bleeds to the panel edges and fades
          out, and eases between colours as tiles are hovered. */}
      <div
        aria-hidden
        className="pointer-events-none absolute -left-4 -right-4 -top-4 -z-10 h-[24rem] transition-[background-color] duration-700 ease-out md:-left-6 md:-right-6 md:-top-6 lg:-left-8 lg:-right-8"
        style={{
          backgroundColor: tint
            ? `color-mix(in srgb, ${tint} 38%, transparent)`
            : "hsl(var(--primary) / 0.12)",
          maskImage: "linear-gradient(to bottom, black 0%, transparent 100%)",
          WebkitMaskImage:
            "linear-gradient(to bottom, black 0%, transparent 100%)",
        }}
      />

      <HomeFilterChips value={filter} onChange={onFilterChange} />

      <h1 className="h-8 truncate text-2xl font-bold tracking-tight md:h-9 md:text-3xl">
        {greeting ?? (
          <span className="inline-block h-6 w-56 animate-pulse rounded-md bg-muted/60 align-middle md:h-7" />
        )}
      </h1>

      {!ready ? (
        <QuickAccessSkeleton count={filter === "podcasts" ? 4 : QUICK_COUNT} />
      ) : (
        items.length > 0 && (
          <QuickAccess items={items} onArtHover={setHoverArt} />
        )
      )}
    </header>
  );
}
