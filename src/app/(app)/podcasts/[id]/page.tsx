"use client";

import {
  ArrowDownUp,
  Check,
  ExternalLink,
  Mic,
  Pause,
  Play,
  Plus,
} from "lucide-react";
import Image from "next/image";
import { useParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { useState } from "react";
import { toast } from "sonner";
import { EpisodeRow } from "@/components/podcasts/episode-row";
import { EmptyState } from "@/components/shared/empty-state";
import { TrackListSkeleton } from "@/components/shared/skeletons";
import { Button } from "@/components/ui/button";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { useArtworkColor } from "@/hooks/useArtworkColor";
import { usePodcast, useSubscribe } from "@/hooks/usePodcasts";
import { episodeToTrack } from "@/lib/podcast-track";

const PAGE = 50;

export default function PodcastPage() {
  const { id } = useParams<{ id: string }>();
  const { data: session } = useSession();
  const [order, setOrder] = useState<"newest" | "oldest">("newest");
  const [limit, setLimit] = useState(PAGE);
  const [aboutOpen, setAboutOpen] = useState(false);
  const { data, isLoading, error, isFetching } = usePodcast(id, order, limit);
  const subscribe = useSubscribe(id);
  const { currentTrack, isPlaying, playTrack, togglePlayPause } =
    useMusicPlayer();
  const tint = useArtworkColor(data?.podcast.imageUrl ?? undefined);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-end gap-6">
          <div className="h-48 w-48 animate-pulse rounded-md bg-muted" />
          <div className="flex-1 space-y-3">
            <div className="h-4 w-24 animate-pulse rounded bg-muted" />
            <div className="h-12 w-2/3 animate-pulse rounded bg-muted" />
          </div>
        </div>
        <TrackListSkeleton />
      </div>
    );
  }
  if (error || !data) {
    return (
      <EmptyState
        icon={<Mic />}
        title="Podcast not found"
        description="It may have been removed."
      />
    );
  }

  const { podcast, episodes, total } = data;
  const playingHere = currentTrack?.podcast?.id === podcast.id;
  // The big button resumes what's playing from this show, else the next
  // unplayed episode (newest first), else the newest.
  const nextUp =
    episodes.find(
      (e) => e.progress && !e.progress.completed && e.progress.position > 0,
    ) ??
    episodes.find((e) => !e.progress?.completed) ??
    episodes[0];

  const playMain = () => {
    if (playingHere) {
      togglePlayPause();
      return;
    }
    if (!nextUp) return;
    const track = episodeToTrack(nextUp);
    playTrack(track, [track], {
      type: "podcast",
      id: podcast.id,
      name: podcast.title,
    });
  };

  const toggleSubscribe = () => {
    if (!session) {
      toast.error("Log in to follow podcasts");
      return;
    }
    subscribe.mutate(!podcast.subscribed, {
      onError: () => toast.error("Could not update your shows"),
    });
  };

  return (
    <div className="space-y-6">
      <div
        className="-mx-4 -mt-4 px-4 pb-6 pt-8 transition-[background] duration-700 md:-mx-6 md:-mt-6 md:px-6 md:pt-12 lg:-mx-8 lg:px-8"
        style={{
          background: `linear-gradient(180deg, ${tint ? `color-mix(in srgb, ${tint} 55%, transparent)` : "hsl(var(--primary) / 0.25)"} 0%, transparent 100%)`,
        }}
      >
        <div className="flex flex-col items-center gap-6 text-center sm:flex-row sm:items-end sm:text-left">
          <div className="relative h-48 w-48 shrink-0 overflow-hidden rounded-md bg-secondary shadow-[0_8px_40px_rgba(0,0,0,0.55)] sm:h-52 sm:w-52 lg:h-60 lg:w-60">
            {podcast.imageUrl ? (
              <Image
                src={podcast.imageUrl}
                alt={podcast.title}
                fill
                className="object-cover"
                sizes="240px"
                priority
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center">
                <Mic className="h-20 w-20 text-muted-foreground/60" />
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-3">
            <p className="text-sm font-medium text-foreground/80">Podcast</p>
            <h1 className="break-words text-3xl font-black leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
              {podcast.title}
            </h1>
            <div className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 text-sm text-foreground/70 sm:justify-start">
              {podcast.author && (
                <span className="font-semibold text-foreground">
                  {podcast.author}
                </span>
              )}
              {podcast.author && <span aria-hidden="true">·</span>}
              <span>
                {total} {total === 1 ? "episode" : "episodes"}
              </span>
              {podcast.categories.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{podcast.categories.slice(0, 2).join(", ")}</span>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-4">
        <Button
          size="icon"
          onClick={playMain}
          disabled={!nextUp && !playingHere}
          aria-label={
            playingHere && isPlaying ? "Pause" : `Play ${podcast.title}`
          }
          className="h-14 w-14 rounded-full shadow-xl shadow-black/40 hover:scale-105 hover:bg-primary"
        >
          {playingHere && isPlaying ? (
            <Pause className="!size-6 fill-current" />
          ) : (
            <Play className="ml-0.5 !size-6 fill-current" />
          )}
        </Button>
        <Button
          variant="outline"
          onClick={toggleSubscribe}
          disabled={subscribe.isPending}
          aria-pressed={podcast.subscribed}
          className="h-9 gap-1.5 rounded-full border-foreground/30 bg-transparent px-4 font-semibold hover:border-foreground hover:bg-transparent"
        >
          {podcast.subscribed ? (
            <Check className="h-4 w-4" />
          ) : (
            <Plus className="h-4 w-4" />
          )}
          {podcast.subscribed ? "Following" : "Follow"}
        </Button>
        {podcast.websiteUrl && (
          <Button
            variant="ghost"
            size="icon"
            asChild
            className="text-muted-foreground hover:text-foreground"
          >
            <a
              href={podcast.websiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Podcast website"
            >
              <ExternalLink className="!size-5" />
            </a>
          </Button>
        )}
      </div>

      {podcast.description && (
        <section className="max-w-3xl space-y-1">
          <h2 className="text-lg font-bold">About</h2>
          <p
            className={`whitespace-pre-line text-sm text-muted-foreground ${aboutOpen ? "" : "line-clamp-3"}`}
          >
            {podcast.description}
          </p>
          {podcast.description.length > 240 && (
            <button
              type="button"
              onClick={() => setAboutOpen((v) => !v)}
              className="text-sm font-semibold text-foreground hover:underline"
            >
              {aboutOpen ? "Show less" : "Show more"}
            </button>
          )}
        </section>
      )}

      <section className="max-w-4xl">
        <div className="flex items-center justify-between border-b border-border pb-2">
          <h2 className="text-lg font-bold">All episodes</h2>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setOrder((o) => (o === "newest" ? "oldest" : "newest"));
              setLimit(PAGE);
            }}
            className="gap-1.5 text-muted-foreground"
          >
            <ArrowDownUp className="h-4 w-4" />
            {order === "newest" ? "Newest first" : "Oldest first"}
          </Button>
        </div>
        {episodes.length === 0 ? (
          <EmptyState icon={<Mic />} title="No episodes yet" className="mt-4" />
        ) : (
          episodes.map((ep) => (
            <EpisodeRow key={ep.id} episode={ep} signedIn={!!session} />
          ))
        )}
        {episodes.length < total && (
          <div className="flex justify-center pt-4">
            <Button
              variant="outline"
              onClick={() => setLimit((l) => l + PAGE)}
              disabled={isFetching}
              className="rounded-full"
            >
              {isFetching ? "Loading…" : "Load more episodes"}
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}
