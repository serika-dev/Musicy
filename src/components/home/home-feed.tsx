"use client";

import { Mic } from "lucide-react";
import { useSession } from "next-auth/react";
import { type MouseEvent, useEffect, useMemo, useRef, useState } from "react";
import { ArtPage } from "@/components/art-page";
import { useContextMenu } from "@/components/context-menu/context-menu-provider";
import { HomePodcasts } from "@/components/home-podcasts";
import { Carousel, CarouselSlide } from "@/components/shared/carousel";
import { MediaCard } from "@/components/shared/media-card";
import { Button } from "@/components/ui/button";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { useFollowedArtists } from "@/hooks/useFollowedArtists";
import { usePlayAlbum } from "@/hooks/usePlayAlbum";
import { usePodcastLibrary } from "@/hooks/usePodcasts";
import { type RecentlyPlayedItem, useUserFeed } from "@/hooks/useUserFeed";
import { albumLabel } from "@/lib/album-label";
import { pickFeatures } from "@/lib/home-features";
import { episodeToTrack, formatEpisodeDuration } from "@/lib/podcast-track";
import { cn } from "@/lib/utils";
import type { Track } from "@/types/track";
import { HomeHero, HomeHeroSkeleton } from "./home-hero";
import { HomeTiles, type RecentItem } from "./home-tiles";
import { Shelf, ShelfSkeleton } from "./shelf";
import {
  AlbumShelf,
  ArtistShelf,
  GenreShelf,
  JustAddedShelf,
  MixShelf,
  PlaylistShelf,
} from "./shelves";
import { SongShelf } from "./song-shelf";

function useGreeting(name?: string | null) {
  // Set after mounting: the server doesn't know the listener's clock.
  const [greeting, setGreeting] = useState("");
  useEffect(() => {
    const update = () => {
      const hour = new Date().getHours();
      const time =
        hour < 5
          ? "Good night"
          : hour < 12
            ? "Good morning"
            : hour < 18
              ? "Good afternoon"
              : "Good evening";
      const first = name?.trim().split(/\s+/)[0];
      setGreeting(first ? `${time}, ${first}` : time);
    };
    update();
    const timer = setInterval(update, 60_000);
    return () => clearInterval(timer);
  }, [name]);
  return greeting;
}

type Recent = RecentItem & {
  badge?: string;
  subtitle?: string;
  artists?: React.ComponentProps<typeof MediaCard>["artists"];
};

function useRecents(
  items: RecentlyPlayedItem[] | undefined,
  fallback:
    | NonNullable<ReturnType<typeof useUserFeed>["data"]>["recentlyPlayed"]
    | undefined,
): Recent[] {
  const { playTrack, currentTrack, togglePlayPause } = useMusicPlayer();
  const playAlbum = usePlayAlbum();
  const { openMenu } = useContextMenu();
  // Older servers only send songs.
  const list: RecentlyPlayedItem[] =
    items ?? (fallback ?? []).map((track) => ({ type: "track", track }));
  return list.map((item) => {
    if (item.type === "album") {
      const { album } = item;
      return {
        key: `album:${album.id}`,
        href: `/albums/${album.id}`,
        title: album.title,
        badge: albumLabel(album.albumType),
        subtitle: album.artist.name,
        artists: album,
        imageUrl: album.coverImageUrl,
        play: () => playAlbum(album.id, item.lastTrackId),
        menu: (e: MouseEvent) =>
          openMenu(
            e,
            { kind: "album", id: album.id },
            { recentKey: `album:${album.id}` },
          ),
      };
    }
    const { track } = item;
    return {
      key: `track:${track.id}`,
      href: `/tracks/${track.id}`,
      title: track.title,
      subtitle: track.artist?.name,
      artists: track,
      imageUrl: track.coverImageUrl ?? track.album?.coverImageUrl,
      play: () =>
        currentTrack?.id === track.id ? togglePlayPause() : playTrack(track),
      menu: (e: MouseEvent) =>
        openMenu(
          e,
          { kind: "track", id: track.id, track },
          { recentKey: `track:${track.id}` },
        ),
    };
  });
}

/** Episodes left half-heard, then the albums and songs played last. */
function ContinueShelf({ recents }: { recents: Recent[] }) {
  const { data } = usePodcastLibrary();
  const { playTrack, currentTrack, togglePlayPause } = useMusicPlayer();
  const { openMenu } = useContextMenu();
  const episodes = (data?.continueListening ?? []).slice(0, 4);
  if (episodes.length + recents.length === 0) return null;

  return (
    <Shelf title="Continue listening">
      <Carousel>
        {episodes.map((ep) => {
          const left =
            ep.progress && ep.duration > 0
              ? ep.duration - ep.progress.position
              : 0;
          const track = episodeToTrack(ep);
          return (
            <CarouselSlide key={ep.id}>
              <MediaCard
                href={`/podcasts/${ep.podcast.id}`}
                title={ep.title}
                badge="Episode"
                subtitle={
                  left > 60
                    ? `${formatEpisodeDuration(left)} left`
                    : ep.podcast.title
                }
                imageUrl={ep.podcast.imageUrl}
                fallback={
                  <Mic className="m-auto size-10 text-muted-foreground" />
                }
                onPlay={() =>
                  currentTrack?.id === track.id
                    ? togglePlayPause()
                    : playTrack(track, [track], {
                        type: "podcast",
                        id: ep.podcast.id,
                        name: ep.podcast.title,
                      })
                }
                onContextMenu={(e) =>
                  openMenu(
                    e,
                    { kind: "episode", episode: ep },
                    { continueListening: true },
                  )
                }
              />
            </CarouselSlide>
          );
        })}
        {recents.map((r) => (
          <CarouselSlide key={r.key}>
            <MediaCard
              href={r.href}
              title={r.title}
              badge={r.badge}
              subtitle={r.subtitle}
              artists={r.artists}
              imageUrl={r.imageUrl}
              onPlay={r.play}
              onContextMenu={r.menu}
            />
          </CarouselSlide>
        ))}
      </Carousel>
    </Shelf>
  );
}

/** On phones the wordmark floats over the cover; once that is gone it needs something behind it. */
function TopFade() {
  const mark = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const el = mark.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) =>
      setScrolled(!entry.isIntersecting),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <>
      <div ref={mark} className="absolute left-0 top-32 h-px w-px" />
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none fixed inset-x-0 top-0 z-30 !m-0 h-[calc(5.5rem+env(safe-area-inset-top))] bg-[linear-gradient(180deg,var(--home-top)_58%,transparent)] transition-opacity duration-300 [--home-top:hsl(var(--background))] [[data-art]>&]:[--home-top:color-mix(in_srgb,var(--art-bg-deep)_40%,hsl(var(--background)))] lg:hidden",
          scrolled ? "opacity-100" : "opacity-0",
        )}
      />
    </>
  );
}

export function HomeFeed() {
  const { data: session } = useSession();
  const { data: feed, isLoading, isError, refetch } = useUserFeed();
  const { data: followed } = useFollowedArtists(16, 0);
  const greeting = useGreeting(session?.user?.name);
  const features = useMemo(
    () => pickFeatures(feed?.followedAlbums ?? [], feed?.newReleases ?? []),
    [feed],
  );
  const [chosen, setChosen] = useState(0);
  const index = Math.min(chosen, Math.max(0, features.length - 1));
  const recents = useRecents(feed?.recentlyPlayedItems, feed?.recentlyPlayed);

  const hero = features.length > 0;
  const topArtists = feed?.topArtists ?? [];
  const topIds = new Set(topArtists.map((a) => a.id));
  // Only the ones not already in the row above.
  const alsoFollowed = (followed?.artists ?? []).filter(
    (a) => !topIds.has(a.id),
  );
  const songs = feed?.recommendedTracks ?? [];
  // Numbered only when they really are the listener's artists' songs in order
  // of plays; with little to go on the feed mixes in new and popular ones.
  const plays = songs.map(
    (t) => (t as Track & { playCount?: number }).playCount ?? 0,
  );
  const ranked =
    (feed?.followedArtistCount ?? 0) + (feed?.recentlyPlayed.length ?? 0) > 0 &&
    plays.every((n, i) => i === 0 || n <= plays[i - 1]);

  return (
    <ArtPage
      artwork={features[index]?.album.coverImageUrl}
      menu={null}
      ambient
      className="relative space-y-9 pb-6 lg:space-y-12"
    >
      <TopFade />
      {hero ? (
        <HomeHero features={features} index={index} onSelect={setChosen} />
      ) : (
        isLoading && <HomeHeroSkeleton />
      )}

      <section
        className={cn(
          "space-y-3.5 lg:space-y-4",
          !hero && !isLoading && "pt-14 lg:pt-4",
        )}
      >
        <h1 className="min-h-8 text-2xl font-black tracking-tight lg:min-h-9 lg:text-3xl">
          {greeting}
        </h1>
        <HomeTiles last={recents[0]} />
      </section>

      {isError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-foreground/[0.07] p-4">
          <p className="text-[0.9375rem]">
            Couldn&apos;t load your recommendations.
          </p>
          <Button onClick={() => refetch()} className="h-11 rounded-full px-5">
            Try again
          </Button>
        </div>
      )}

      {isLoading ? (
        <ShelfSkeleton />
      ) : (
        <ContinueShelf recents={recents.slice(1)} />
      )}

      <MixShelf />

      {songs.length > 0 && (
        <Shelf
          title={ranked ? "Popular from your artists" : "Songs for you"}
          subtitle={
            ranked
              ? "Their most played songs you haven't heard lately"
              : undefined
          }
        >
          <SongShelf
            tracks={songs}
            ranked={ranked}
            context={{ type: "standalone", name: "Made for you" }}
          />
        </Shelf>
      )}

      <AlbumShelf
        title="From artists you follow"
        albums={feed?.followedAlbums ?? []}
      />

      <GenreShelf />

      <ArtistShelf title="Your top artists" artists={topArtists} />

      <AlbumShelf
        title="More to explore"
        subtitle="Close to what you've been playing"
        href="/albums"
        albums={feed?.discoverAlbums ?? []}
      />

      <ArtistShelf
        title="Artists you might like"
        href="/artists"
        artists={feed?.recommendedArtists ?? []}
      />

      <HomePodcasts />
      <PlaylistShelf />
      <JustAddedShelf />
      <ArtistShelf
        title="Also in your library"
        href="/library"
        artists={alsoFollowed}
      />
    </ArtPage>
  );
}
