"use client";

import { Play } from "lucide-react";
import Link from "next/link";
import { useContextMenu } from "@/components/context-menu/context-menu-provider";
import { CarouselSlide } from "@/components/shared/carousel";
import { MediaCard } from "@/components/shared/media-card";
import { Button } from "@/components/ui/button";
import type { RecentlyPlayedItem, useUserFeed } from "@/hooks/useUserFeed";
import { artworkUrl } from "@/lib/image-url";
import { HomeShelf, ShelfSkeleton } from "./home-shelf";
import { albumTypeLabel } from "./labels";
import { onPlayClick, useHomePlayback } from "./use-home-playback";

type Feed = ReturnType<typeof useUserFeed>["data"];

/** What the listener played last: albums resume at the track they were on. */
export function JumpBackIn({
  feed,
  loading,
}: {
  feed: Feed;
  loading: boolean;
}) {
  const { openMenu } = useContextMenu();
  const { playTrack, playAlbum } = useHomePlayback();

  if (loading) return <ShelfSkeleton />;

  // Album plays come back grouped as one album entry; older API responses
  // only have recentlyPlayed, so treat each of those as a track.
  const recentItems: RecentlyPlayedItem[] =
    feed?.recentlyPlayedItems ??
    (feed?.recentlyPlayed ?? []).map((track) => ({
      type: "track" as const,
      track,
    }));

  const items = recentItems.slice(0, 12).map((item) => {
    if (item.type === "album") {
      const { album } = item;
      return {
        key: `album-${album.id}`,
        href: `/albums/${album.id}`,
        title: album.title,
        badge: albumTypeLabel(album.albumType),
        subtitle: album.artist.name,
        artists: album,
        imageUrl: album.coverImageUrl ?? undefined,
        play: onPlayClick(() => playAlbum(album.id, item.lastTrackId)),
        menu: (e: React.MouseEvent) =>
          openMenu(
            e,
            { kind: "album", id: album.id },
            { recentKey: `album:${album.id}` },
          ),
      };
    }
    const { track } = item;
    return {
      key: `track-${track.id}`,
      href: `/tracks/${track.id}`,
      title: track.title,
      badge: undefined,
      subtitle: track.artist?.name,
      artists: track,
      imageUrl: track.album?.coverImageUrl || track.coverImageUrl,
      play: onPlayClick(() => playTrack(track)),
      menu: (e: React.MouseEvent) =>
        openMenu(
          e,
          { kind: "track", id: track.id, track },
          { recentKey: `track:${track.id}` },
        ),
    };
  });

  if (items.length === 0) return null;

  // A single item gets a wide "resume" card rather than a lonely carousel.
  if (items.length === 1) {
    const [item] = items;
    return (
      <section className="space-y-3 md:space-y-4" aria-label="Jump back in">
        <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
          Jump back in
        </h2>
        {/* biome-ignore lint/a11y/noStaticElementInteractions: right-click menu only; the link and buttons inside are the controls */}
        <div
          onContextMenu={item.menu}
          className="group flex items-center justify-between gap-4 rounded-lg bg-foreground/[0.06] p-3 transition-colors hover:bg-foreground/[0.1] sm:p-4"
        >
          <div className="flex min-w-0 items-center gap-4">
            <div className="relative h-16 w-16 flex-shrink-0 overflow-hidden rounded-md bg-secondary shadow-lg shadow-black/40 sm:h-20 sm:w-20">
              {/* biome-ignore lint/performance/noImgElement: remote artwork from arbitrary hosts */}
              <img
                src={artworkUrl(item.imageUrl, 256) || "/placeholder-album.png"}
                alt=""
                className="h-full w-full object-cover"
              />
            </div>
            <div className="min-w-0 space-y-1">
              <span className="text-xs font-medium text-muted-foreground">
                {item.badge ? `${item.badge} · Last played` : "Last played"}
              </span>
              <h3 className="truncate text-base font-bold text-foreground sm:text-lg">
                <Link href={item.href} className="hover:underline">
                  {item.title}
                </Link>
              </h3>
              <p className="truncate text-xs text-muted-foreground sm:text-sm">
                {item.subtitle}
              </p>
            </div>
          </div>
          <Button
            className="h-10 shrink-0 rounded-full px-4 font-semibold hover:scale-105 hover:bg-primary sm:px-5"
            onClick={item.play}
            aria-label={`Resume ${item.title}`}
          >
            <Play className="h-4 w-4 shrink-0 fill-current sm:mr-2" />
            <span className="hidden sm:inline">Resume</span>
          </Button>
        </div>
      </section>
    );
  }

  return (
    <HomeShelf title="Jump back in">
      {items.map((item) => (
        <CarouselSlide key={item.key}>
          <MediaCard
            href={item.href}
            title={item.title}
            badge={item.badge}
            subtitle={item.subtitle}
            artists={item.artists}
            imageUrl={item.imageUrl}
            onPlay={item.play}
            onContextMenu={item.menu}
          />
        </CarouselSlide>
      ))}
    </HomeShelf>
  );
}
