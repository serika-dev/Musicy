"use client";

import { Mic } from "lucide-react";
import Link from "next/link";
import { useContextMenu } from "@/components/context-menu/context-menu-provider";
import { HomeShelf, ShelfSkeleton } from "@/components/home/home-shelf";
import { CarouselSlide } from "@/components/shared/carousel";
import { EmptyState } from "@/components/shared/empty-state";
import { MediaCard } from "@/components/shared/media-card";
import { Button } from "@/components/ui/button";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { usePodcastLibrary, usePodcasts } from "@/hooks/usePodcasts";
import {
  episodeToTrack,
  formatEpisodeDate,
  formatEpisodeDuration,
  type PodcastEpisodeItem,
} from "@/lib/podcast-track";

const micFallback = <Mic className="h-10 w-10 text-muted-foreground" />;

function usePlayEpisode() {
  const { playTrack } = useMusicPlayer();
  return (ep: PodcastEpisodeItem) => {
    const track = episodeToTrack(ep);
    playTrack(track, [track], {
      type: "podcast",
      id: ep.podcast.id,
      name: ep.podcast.title,
    });
  };
}

interface PodcastSectionProps {
  /**
   * Show a placeholder while loading (the Podcasts filter, where these are
   * the main content). Otherwise the section simply appears once loaded.
   */
  skeleton?: boolean;
}

/** Episodes the listener is partway through. */
export function HomeContinueEpisodes({ skeleton = false }: PodcastSectionProps) {
  const { data, isLoading } = usePodcastLibrary();
  const play = usePlayEpisode();
  const { openMenu } = useContextMenu();
  if (isLoading) return skeleton ? <ShelfSkeleton /> : null;
  const episodes = data?.continueListening ?? [];
  if (episodes.length === 0) return null;

  return (
    <HomeShelf title="Continue listening" href="/podcasts">
      {episodes.map((ep) => {
        const left =
          ep.progress && ep.duration > 0 ? ep.duration - ep.progress.position : 0;
        return (
          <CarouselSlide key={ep.id}>
            <MediaCard
              href={`/podcasts/${ep.podcast.id}`}
              title={ep.title}
              badge="Episode"
              subtitle={left > 60 ? `${formatEpisodeDuration(left)} left` : ep.podcast.title}
              imageUrl={ep.imageUrl || ep.podcast.imageUrl}
              fallback={micFallback}
              onPlay={(e) => {
                e.preventDefault();
                e.stopPropagation();
                play(ep);
              }}
              onContextMenu={(e) =>
                openMenu(e, { kind: "episode", episode: ep }, { continueListening: true })
              }
            />
          </CarouselSlide>
        );
      })}
    </HomeShelf>
  );
}

/** New episodes from the shows the listener follows (Podcasts filter). */
export function HomeLatestEpisodes({ skeleton = false }: PodcastSectionProps) {
  const { data, isLoading } = usePodcastLibrary();
  const play = usePlayEpisode();
  const { openMenu } = useContextMenu();
  if (isLoading) return skeleton ? <ShelfSkeleton /> : null;
  const inProgress = new Set((data?.continueListening ?? []).map((ep) => ep.id));
  const episodes = (data?.latestEpisodes ?? [])
    .filter((ep) => !inProgress.has(ep.id) && !ep.progress?.completed)
    .slice(0, 16);
  if (episodes.length === 0) return null;

  return (
    <HomeShelf title="New episodes" subtitle="From shows you follow" href="/podcasts">
      {episodes.map((ep) => {
        const date = formatEpisodeDate(ep.publishedAt);
        const length = formatEpisodeDuration(ep.duration);
        return (
          <CarouselSlide key={ep.id}>
            <MediaCard
              href={`/podcasts/${ep.podcast.id}`}
              title={ep.title}
              badge={date || "Episode"}
              subtitle={length || ep.podcast.title}
              imageUrl={ep.imageUrl || ep.podcast.imageUrl}
              fallback={micFallback}
              onPlay={(e) => {
                e.preventDefault();
                e.stopPropagation();
                play(ep);
              }}
              onContextMenu={(e) => openMenu(e, { kind: "episode", episode: ep })}
            />
          </CarouselSlide>
        );
      })}
    </HomeShelf>
  );
}

/** Shows the listener follows first, then the rest of the catalogue. */
export function HomePodcasts({ skeleton = false }: PodcastSectionProps) {
  const { data: library, isLoading: libraryLoading } = usePodcastLibrary();
  const { data: browse, isLoading: browseLoading } = usePodcasts("");
  if (libraryLoading || browseLoading) return skeleton ? <ShelfSkeleton subtitle /> : null;
  const followed = library?.subscriptions ?? [];
  const followedIds = new Set(followed.map((p) => p.id));
  const shows = [
    ...followed,
    ...(browse?.podcasts ?? []).filter((p) => !followedIds.has(p.id)),
  ].slice(0, 16);
  if (shows.length === 0) return null;

  return (
    <HomeShelf
      title={followed.length > 0 ? "Your podcasts" : "Podcasts"}
      subtitle={followed.length > 0 ? undefined : "Shows to listen to"}
      href="/podcasts"
    >
      {shows.map((p) => (
        <CarouselSlide key={p.id}>
          <MediaCard
            href={`/podcasts/${p.id}`}
            title={p.title}
            badge="Podcast"
            subtitle={p.author || `${p._count.episodes} episodes`}
            imageUrl={p.imageUrl}
            fallback={micFallback}
          />
        </CarouselSlide>
      ))}
    </HomeShelf>
  );
}

/**
 * The Podcasts filter when there's nothing at all to show: no episodes in
 * progress, no follows and no shows in the catalogue.
 */
export function HomePodcastsEmpty() {
  const { data: library, isLoading: libraryLoading } = usePodcastLibrary();
  const { data: browse, isLoading: browseLoading } = usePodcasts("");
  if (libraryLoading || browseLoading) return null;
  const nothing =
    (library?.continueListening.length ?? 0) === 0 &&
    (library?.latestEpisodes.length ?? 0) === 0 &&
    (library?.subscriptions.length ?? 0) === 0 &&
    (browse?.podcasts.length ?? 0) === 0;
  if (!nothing) return null;
  return (
    <EmptyState
      icon={<Mic />}
      title="No podcasts yet"
      description="Shows you follow and episodes you're partway through will show up here."
      action={
        <Button asChild className="rounded-full">
          <Link href="/podcasts">Browse podcasts</Link>
        </Button>
      }
    />
  );
}
