"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BadgeCheck,
  Blend,
  Disc3,
  Download,
  Heart,
  ListMusic,
  Mic,
} from "lucide-react";
import Image from "next/image";
import { useSession } from "next-auth/react";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { ArtistImage } from "@/components/artist-image";
import { useDailyMixes } from "@/hooks/useDailyMixes";
import { useFollowedArtists } from "@/hooks/useFollowedArtists";
import { useLikedSongs } from "@/hooks/useLikedSongs";
import { usePlaylists } from "@/hooks/usePlaylist";
import { usePodcastLibrary } from "@/hooks/usePodcasts";
import { useSavedAlbums } from "@/hooks/useSavedAlbums";
import { useSettings } from "@/hooks/useSettings";
import { type ArtworkWidth, artworkUrl } from "@/lib/image-url";
import {
  type ArrangeItem,
  arrangeLibrary,
  type DropPosition,
  type ItemKind,
  planMove,
} from "@/lib/library-items";
import {
  DEFAULT_LIBRARY_LAYOUT,
  type LibraryLayout,
  type LibrarySort,
} from "@/lib/settings-defaults";
import type { Track } from "@/types/track";

export type LibraryFilter = "all" | ItemKind;

export const KIND_LABEL: Record<ItemKind, string> = {
  playlists: "Playlists",
  mixes: "Mixes",
  albums: "Albums",
  artists: "Artists",
  podcasts: "Podcasts",
};

export const SORTS: { id: LibrarySort; label: string }[] = [
  { id: "type", label: "Type" },
  { id: "recent", label: "Recent" },
  { id: "alphabetical", label: "Alphabetical" },
  { id: "creator", label: "Creator" },
  { id: "custom", label: "Custom order" },
];

export interface LibraryItem extends ArrangeItem {
  href: string;
  subtitle: ReactNode;
  /** Plain-text subtitle, for search. */
  subtitleText: string;
  /** Artwork; `width` is the picture asked for, `sizes` the slot it fills. */
  art: (sizes: string, width?: ArtworkWidth) => ReactNode;
  /** Artists get round artwork. */
  round?: boolean;
  /** Only shown under its own filter, or when pinned. */
  quiet?: boolean;
  /** Can be started with one press. */
  playable?: boolean;
  /** A song can be dropped on it. */
  takesSongs?: boolean;
  /** Already loaded, so it plays at once. */
  tracks?: Track[];
}

/** What the queue was started from. */
export interface PlayingFrom {
  type?: string | null;
  id?: string;
  name?: string;
}

export const LIKED = "Liked Songs";
export const topTracksOf = (artist: string) => `${artist} - Top Tracks`;

export function isPlayingFrom(item: LibraryItem, from: PlayingFrom): boolean {
  const id = item.key.slice(item.key.indexOf(":") + 1);
  switch (from.type) {
    case "standalone":
      return item.key === "special:liked"
        ? from.name === LIKED
        : item.kind === "artists" && from.name === topTracksOf(item.title);
    case "album":
    case "playlist":
    case "podcast":
      return item.key === `${from.type}:${from.id}`;
    case "daily-mix":
      return item.kind === "mixes" && id === from.id;
    default:
      return false;
  }
}

const Emblem = ({ from, children }: { from: string; children: ReactNode }) => (
  <span
    className={`flex h-full w-full items-center justify-center bg-gradient-to-br text-white [&_svg]:size-[42%] ${from}`}
  >
    {children}
  </span>
);

function cover(src: string | null | undefined, fallback: ReactNode) {
  return (sizes: string, width: ArtworkWidth = 128) =>
    src ? (
      <Image
        src={artworkUrl(src, width) ?? src}
        alt=""
        fill
        unoptimized
        className="object-cover"
        sizes={sizes}
      />
    ) : (
      <span className="flex h-full w-full items-center justify-center bg-secondary text-muted-foreground [&_svg]:size-[42%]">
        {fallback}
      </span>
    );
}

const time = (date?: string | null) => (date ? Date.parse(date) || 0 : 0);
const songs = (n: number) =>
  `${n.toLocaleString()} ${n === 1 ? "song" : "songs"}`;

/** Everything in Your Library, in natural order. */
function useLibraryItems() {
  const { status } = useSession();
  const on = status === "authenticated";
  const { data: playlists, isPending: noPlaylists } = usePlaylists(
    true,
    50,
    0,
    on,
  );
  const { data: artists } = useFollowedArtists(200, 0);
  const { data: mixes } = useDailyMixes();
  const { data: podcasts } = usePodcastLibrary(on);
  const { data: albums, isPending: noAlbums } = useSavedAlbums(on);
  const { data: liked } = useLikedSongs(1);
  const likedCount = liked?.total;

  const items = useMemo<LibraryItem[]>(() => {
    const text = (subtitle: string) => ({ subtitle, subtitleText: subtitle });
    return [
      {
        key: "special:liked",
        kind: "playlists",
        href: "/liked-songs",
        title: LIKED,
        creator: "",
        playable: true,
        takesSongs: true,
        ...text(likedCount === undefined ? "Playlist" : songs(likedCount)),
        art: () => (
          <Emblem from="from-[#ff8fab] to-[#8a1f52]">
            <Heart className="fill-current" />
          </Emblem>
        ),
      },
      {
        key: "special:downloads",
        kind: "playlists",
        href: "/downloads",
        title: "Downloads",
        creator: "",
        ...text("On this device"),
        art: () => (
          <Emblem from="from-[#6fdcb0] to-[#14664a]">
            <Download />
          </Emblem>
        ),
      },
      ...(playlists?.playlists ?? []).map(
        (p): LibraryItem => ({
          key: `playlist:${p.id}`,
          kind: "playlists",
          href: `/playlists/${p.id}`,
          title: p.name,
          creator: p.owner.displayName || p.owner.username || "",
          addedAt: time(p.createdAt),
          playable: true,
          takesSongs: true,
          ...text(`Playlist · ${songs(p._count.tracks)}`),
          art: cover(p.coverImageUrl, <ListMusic />),
        }),
      ),
      ...(Array.isArray(mixes) ? mixes : []).map(
        (m): LibraryItem => ({
          key: `mix:${m.id}`,
          kind: "mixes",
          href: `/daily-mixes/${m.id}`,
          title: m.name,
          creator: "Musicy",
          playable: true,
          tracks: m.tracks,
          ...text(`Mix · ${songs(m.tracks?.length ?? 0)}`),
          art: cover(m.coverImageUrl, <Blend />),
        }),
      ),
      ...(albums?.albums ?? []).map(
        (a): LibraryItem => ({
          key: `album:${a.id}`,
          kind: "albums",
          href: `/albums/${a.id}`,
          title: a.title,
          creator: a.artist.name,
          addedAt: time(a.savedAt),
          playable: true,
          ...text(`Album · ${a.artist.name}`),
          art: cover(a.coverImageUrl, <Disc3 />),
        }),
      ),
      ...(artists?.artists ?? []).map(
        (a): LibraryItem => ({
          key: `artist:${a.id}`,
          kind: "artists",
          href: `/artists/${a.id}`,
          title: a.name,
          creator: a.name,
          addedAt: time((a as { followedAt?: string }).followedAt),
          playable: true,
          round: true,
          subtitleText: "Artist",
          subtitle: (
            <span className="inline-flex items-center gap-1">
              Artist
              {a.verified && (
                <BadgeCheck
                  className="size-3.5 text-primary"
                  aria-label="Verified"
                />
              )}
            </span>
          ),
          art: () => (
            <ArtistImage
              artistId={a.id}
              artistImageUrl={a.imageUrl}
              artistName={a.name}
              className="h-full w-full object-cover"
              fallbackClassName="flex h-full w-full items-center justify-center bg-secondary"
            />
          ),
        }),
      ),
      {
        key: "special:podcasts",
        kind: "podcasts",
        href: "/podcasts",
        title: "Podcasts",
        creator: "",
        // Of no use in the full list until a show is followed.
        quiet: !podcasts?.subscriptions.length,
        ...text("Browse and follow shows"),
        art: () => (
          <Emblem from="from-[#6fd6e0] to-[#155e6b]">
            <Mic />
          </Emblem>
        ),
      },
      ...(podcasts?.subscriptions ?? []).map(
        (p): LibraryItem => ({
          key: `podcast:${p.id}`,
          kind: "podcasts",
          href: `/podcasts/${p.id}`,
          title: p.title,
          creator: p.author || "",
          ...text(`Podcast · ${p.author || `${p._count.episodes} episodes`}`),
          art: cover(p.imageUrl, <Mic />),
        }),
      ),
    ];
  }, [playlists, artists, mixes, podcasts, albums, likedCount]);

  return { items, loading: on && (noPlaylists || noAlbums) };
}

/** When things were last played; only asked for while sorting by it. */
function usePlayed(on: boolean, from: PlayingFrom) {
  const queryClient = useQueryClient();
  const { data } = useQuery<{ played: Record<string, number> }>({
    queryKey: ["library-recents"],
    queryFn: async () => {
      const res = await fetch("/api/user/library-recents");
      if (!res.ok) throw new Error(`Recents answered ${res.status}`);
      return res.json();
    },
    enabled: on,
    staleTime: 60_000,
  });
  // Something else is on: ask again once that play has been noted down.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the collection changes
  useEffect(() => {
    if (!on) return;
    const later = setTimeout(
      () => queryClient.invalidateQueries({ queryKey: ["library-recents"] }),
      2500,
    );
    return () => clearTimeout(later);
  }, [on, from.type, from.id, queryClient]);
  return data?.played;
}

/** Your Library: its items in order, and everything that changes the order. */
export function useLibrary(from: PlayingFrom) {
  const { items, loading } = useLibraryItems();
  const { settings, updateSettings, isLoading: noSettings } = useSettings();
  const layout: LibraryLayout =
    settings.libraryLayout ?? DEFAULT_LIBRARY_LAYOUT;
  const played = usePlayed(layout.sort === "recent", from);
  const { pinned, rest } = useMemo(
    () => arrangeLibrary(items, layout, played),
    [items, layout, played],
  );

  const save = (patch: Partial<LibraryLayout>) =>
    updateSettings({ libraryLayout: { ...layout, ...patch } });
  const shown = rest.map((it) => it.key);

  return {
    items,
    pinned,
    rest,
    loading: loading || noSettings,
    sort: layout.sort,
    setSort: (sort: LibrarySort) =>
      // Switching to custom keeps whatever order is on screen now.
      save(sort === "custom" ? { sort, order: shown } : { sort }),
    isPinned: (key: string) => layout.pinned.includes(key),
    togglePin: (key: string) =>
      save({
        pinned: layout.pinned.includes(key)
          ? layout.pinned.filter((k) => k !== key)
          : [key, ...layout.pinned],
      }),
    move: (key: string, target: string, pos: DropPosition) => {
      if (key !== target) save(planMove(layout, shown, key, target, pos));
    },
  };
}

export type Library = ReturnType<typeof useLibrary>;

/** What to say when a filter comes up empty. */
export const EMPTY_HINT: Record<ItemKind, { title: string; text: string }> = {
  playlists: {
    title: "Create your first playlist",
    text: "It's easy, we'll help you.",
  },
  albums: {
    title: "Save your first album",
    text: "Tap ⊕ on any album page to keep it here.",
  },
  podcasts: {
    title: "Follow your first podcast",
    text: "Follow a show on its podcast page to keep it here.",
  },
  artists: {
    title: "Follow your first artist",
    text: "Tap follow on any artist page to keep them here.",
  },
  mixes: {
    title: "Your mixes are brewing",
    text: "Listen to a few songs and daily mixes will appear.",
  },
};

export function matchesQuery(item: LibraryItem, query: string): boolean {
  const q = query.trim().toLocaleLowerCase();
  return (
    !q ||
    [item.title, item.subtitleText, item.creator].some((s) =>
      s.toLocaleLowerCase().includes(q),
    )
  );
}

/** Dragging rows into another order. `axis` is the way the list runs. */
export function useReorder(move: Library["move"]) {
  const [dragged, setDragged] = useState<string | null>(null);
  const [over, setOver] = useState<{ key: string; pos: DropPosition } | null>(
    null,
  );
  const end = () => {
    setDragged(null);
    setOver(null);
  };
  return {
    /** Where the line goes on this row, if anywhere. */
    mark: (key: string) =>
      dragged && dragged !== key && over?.key === key ? over.pos : null,
    rowProps: (key: string, axis: "x" | "y") => ({
      draggable: true,
      onDragStart: (e: React.DragEvent) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", key);
        setDragged(key);
      },
      onDragOver: (e: React.DragEvent) => {
        if (!dragged) return;
        e.preventDefault();
        const box = e.currentTarget.getBoundingClientRect();
        const before =
          axis === "x"
            ? e.clientX < box.left + box.width / 2
            : e.clientY < box.top + box.height / 2;
        const pos = before ? "before" : "after";
        if (over?.key !== key || over.pos !== pos) setOver({ key, pos });
      },
      onDrop: (e: React.DragEvent) => {
        if (!dragged) return;
        e.preventDefault();
        if (over) move(dragged, over.key, over.pos);
        end();
      },
      onDragEnd: end,
    }),
  };
}
