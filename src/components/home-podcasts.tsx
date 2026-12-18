"use client";

import { Mic } from "lucide-react";
import { useContextMenu } from "@/components/context-menu/context-menu-provider";
import { Carousel, CarouselSlide } from "@/components/shared/carousel";
import { MediaCard } from "@/components/shared/media-card";
import { SectionHeader } from "@/components/shared/section-header";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { usePodcastLibrary, usePodcasts } from "@/hooks/usePodcasts";
import {
  episodeToTrack,
  formatEpisodeDuration,
  type PodcastEpisodeItem,
} from "@/lib/podcast-track";

/** Episodes the listener is partway through. */
export function HomeContinueEpisodes() {
  const { data } = usePodcastLibrary();
  const { playTrack } = useMusicPlayer();
  const { openMenu } = useContextMenu();
  const episodes = data?.continueListening ?? [];
  if (episodes.length === 0) return null;

  const play = (ep: PodcastEpisodeItem) => {
    const track = episodeToTrack(ep);
    playTrack(track, [track], {
      type: "podcast",
      id: ep.podcast.id,
      name: ep.podcast.title,
    });
  };

  return (
    <section className="space-y-4 md:space-y-6">
      <SectionHeader title="Continue listening" href="/podcasts" />
      <Carousel>
        {episodes.map((ep) => {
          const left =
            ep.progress && ep.duration > 0
              ? ep.duration - ep.progress.position
              : 0;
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
                fallback={<Mic className="h-10 w-10 text-muted-foreground" />}
                onPlay={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  play(ep);
                }}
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
      </Carousel>
    </section>
  );
}

/** Shows the listener follows first, then the rest of the catalogue. */
export function HomePodcasts() {
  const { data: library } = usePodcastLibrary();
  const { data: browse } = usePodcasts("");
  const followed = library?.subscriptions ?? [];
  const followedIds = new Set(followed.map((p) => p.id));
  const shows = [
    ...followed,
    ...(browse?.podcasts ?? []).filter((p) => !followedIds.has(p.id)),
  ].slice(0, 16);
  if (shows.length === 0) return null;

  return (
    <section className="space-y-4 md:space-y-6">
      <SectionHeader
        title={followed.length > 0 ? "Your podcasts" : "Podcasts"}
        subtitle={followed.length > 0 ? undefined : "Shows to listen to"}
        href="/podcasts"
      />
      <Carousel>
        {shows.map((p) => (
          <CarouselSlide key={p.id}>
            <MediaCard
              href={`/podcasts/${p.id}`}
              title={p.title}
              badge="Podcast"
              subtitle={p.author || `${p._count.episodes} episodes`}
              imageUrl={p.imageUrl}
              fallback={<Mic className="h-10 w-10 text-muted-foreground" />}
            />
          </CarouselSlide>
        ))}
      </Carousel>
    </section>
  );
}
