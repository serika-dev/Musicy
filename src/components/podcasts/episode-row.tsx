"use client";

import { Check, Pause, Play } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useContextMenu } from "@/components/context-menu/context-menu-provider";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { useMarkPlayed } from "@/hooks/usePodcasts";
import {
  episodeToTrack,
  formatEpisodeDate,
  formatEpisodeDuration,
  type PodcastEpisodeItem,
} from "@/lib/podcast-track";
import { cn } from "@/lib/utils";

interface EpisodeRowProps {
  episode: PodcastEpisodeItem;
  /** Show the podcast's artwork and name (lists mixing several shows). */
  showPodcast?: boolean;
  signedIn?: boolean;
}

export function EpisodeRow({
  episode,
  showPodcast = false,
  signedIn = true,
}: EpisodeRowProps) {
  const { currentTrack, isPlaying, playTrack, togglePlayPause } =
    useMusicPlayer();
  const markPlayed = useMarkPlayed();
  const { openMenu } = useContextMenu();
  const [expanded, setExpanded] = useState(false);

  const isCurrent = currentTrack?.podcast?.episodeId === episode.id;
  const completed = episode.progress?.completed ?? false;
  const position = episode.progress?.position ?? 0;
  const remaining =
    episode.duration > 0 && position > 0 ? episode.duration - position : 0;
  const meta = [
    formatEpisodeDate(episode.publishedAt),
    remaining > 0 && !completed
      ? `${formatEpisodeDuration(remaining)} left`
      : formatEpisodeDuration(episode.duration),
  ].filter(Boolean);

  const play = () => {
    if (isCurrent) {
      togglePlayPause();
      return;
    }
    const track = episodeToTrack(episode);
    playTrack(track, [track], {
      type: "podcast",
      id: episode.podcast.id,
      name: episode.podcast.title,
    });
  };

  return (
    <article
      onContextMenu={(e) => openMenu(e, { kind: "episode", episode })}
      className="group flex gap-4 border-b border-border/60 py-4 last:border-b-0"
    >
      {showPodcast && (
        <Link
          href={`/podcasts/${episode.podcast.id}`}
          className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-secondary sm:h-20 sm:w-20"
        >
          {episode.podcast.imageUrl && (
            <Image
              src={episode.podcast.imageUrl}
              alt=""
              fill
              sizes="80px"
              className="object-cover"
            />
          )}
        </Link>
      )}
      <div className="min-w-0 flex-1 space-y-1.5">
        {showPodcast && (
          <Link
            href={`/podcasts/${episode.podcast.id}`}
            className="block truncate text-xs font-medium text-muted-foreground hover:text-foreground hover:underline"
          >
            {episode.podcast.title}
          </Link>
        )}
        <h3
          className={cn(
            "text-[1.0625rem] font-bold leading-snug",
            isCurrent ? "text-primary" : "text-foreground",
          )}
        >
          {episode.title}
        </h3>
        {episode.description && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className={cn(
              "block w-full whitespace-pre-line text-left text-sm text-muted-foreground",
              !expanded && "line-clamp-2",
            )}
          >
            {episode.description}
          </button>
        )}
        <div className="flex items-center gap-3 pt-1">
          <Button
            size="icon"
            onClick={play}
            aria-label={
              isCurrent && isPlaying ? "Pause" : `Play ${episode.title}`
            }
            className="size-11 shrink-0 rounded-full hover:bg-primary"
          >
            {isCurrent && isPlaying ? (
              <Pause className="!size-4 fill-current" />
            ) : (
              <Play className="ml-0.5 !size-4 fill-current" />
            )}
          </Button>
          <span className="text-[0.8125rem] text-muted-foreground">
            {meta.join(" · ")}
            {episode.explicit && (
              <span className="ml-2 rounded-sm bg-muted-foreground/30 px-1 text-[0.625rem] font-bold text-foreground">
                E
              </span>
            )}
          </span>
          {remaining > 0 && !completed && (
            <span
              className="h-1 w-16 overflow-hidden rounded-full bg-foreground/15"
              aria-hidden
            >
              <span
                className="block h-full rounded-full bg-primary"
                style={{
                  width: `${Math.min(100, (position / episode.duration) * 100)}%`,
                }}
              />
            </span>
          )}
          {signedIn && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                markPlayed.mutate({
                  episodeId: episode.id,
                  completed: !completed,
                })
              }
              disabled={markPlayed.isPending}
              aria-pressed={completed}
              className={cn(
                "-mr-2 ml-auto h-11 gap-1.5 rounded-full px-3 text-xs",
                completed ? "text-primary" : "text-muted-foreground",
              )}
            >
              <Check className="h-3.5 w-3.5" />
              {completed ? "Played" : "Mark played"}
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}
