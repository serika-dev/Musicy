"use client";

import { ArrowDownUp, Check, ExternalLink, Mic, Plus } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useState } from "react";
import { toast } from "sonner";
import { ArtHero, ArtHeroSkeleton, ArtPage } from "@/components/art-page";
import { GlassButton } from "@/components/glass-button";
import { EpisodeRow } from "@/components/podcasts/episode-row";
import { EmptyState } from "@/components/shared/empty-state";
import { MoreText } from "@/components/shared/more-text";
import { SectionHeader } from "@/components/shared/section-header";
import { TrackListSkeleton } from "@/components/shared/skeletons";
import { Button } from "@/components/ui/button";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { usePodcast, useSubscribe } from "@/hooks/usePodcasts";
import { episodeToTrack } from "@/lib/podcast-track";

const PAGE = 50;

export default function PodcastPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data: session } = useSession();
  const [order, setOrder] = useState<"newest" | "oldest">("newest");
  const [limit, setLimit] = useState(PAGE);
  const { data, isLoading, error, isFetching } = usePodcast(id, order, limit);
  const subscribe = useSubscribe(id);
  const { currentTrack, isPlaying, playTrack, togglePlayPause } =
    useMusicPlayer();

  if (isLoading) {
    return (
      <div className="space-y-6">
        <ArtHeroSkeleton />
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
        action={<Button onClick={() => router.back()}>Go back</Button>}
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
      toast.error("Sign in to Musicy to follow podcasts");
      return;
    }
    subscribe.mutate(!podcast.subscribed, {
      onError: () => toast.error("Could not update your shows"),
    });
  };

  return (
    <ArtPage
      artwork={podcast.imageUrl}
      menu={{ kind: "podcast", id: podcast.id }}
      className="space-y-6 lg:space-y-8"
    >
      <ArtHero
        heading
        title={podcast.title}
        artwork={podcast.imageUrl}
        emblem={<Mic />}
        tags={["Podcast", ...podcast.categories.slice(0, 2)]}
        subtitle={podcast.author}
        meta={[
          `${total.toLocaleString()} ${total === 1 ? "episode" : "episodes"}`,
          nextUp &&
            !playingHere &&
            (nextUp.progress?.position && !nextUp.progress.completed
              ? `Continue: ${nextUp.title}`
              : null),
        ]}
        isPlaying={playingHere && isPlaying}
        canPlay={playingHere || !!nextUp}
        onPlay={playMain}
        actions={
          <>
            <GlassButton
              filled={!!podcast.subscribed}
              className="lg:w-auto lg:gap-2 lg:px-5"
              onClick={toggleSubscribe}
              disabled={subscribe.isPending}
              aria-pressed={!!podcast.subscribed}
              aria-label={podcast.subscribed ? "Unfollow" : "Follow"}
            >
              {podcast.subscribed ? <Check strokeWidth={2.6} /> : <Plus />}
              <span className="hidden text-sm font-semibold lg:inline">
                {podcast.subscribed ? "Following" : "Follow"}
              </span>
            </GlassButton>
            {podcast.websiteUrl && (
              <a
                href={podcast.websiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${podcast.title} website`}
                className="glass-control springy flex size-12 items-center justify-center rounded-full text-[var(--art-accent)] outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <ExternalLink className="size-[1.375rem]" />
              </a>
            )}
          </>
        }
      />

      {podcast.description && <MoreText>{podcast.description}</MoreText>}

      <section className="max-w-4xl">
        <SectionHeader
          title="Episodes"
          action={
            episodes.length > 1 && (
              <Button
                variant="ghost"
                onClick={() => {
                  setOrder((o) => (o === "newest" ? "oldest" : "newest"));
                  setLimit(PAGE);
                }}
                className="-mr-3 h-11 gap-1.5 rounded-full text-muted-foreground"
              >
                <ArrowDownUp className="h-4 w-4" />
                {order === "newest" ? "Newest first" : "Oldest first"}
              </Button>
            )
          }
        />
        {episodes.length === 0 ? (
          <EmptyState icon={<Mic />} title="No episodes yet" />
        ) : (
          episodes.map((ep) => (
            <EpisodeRow key={ep.id} episode={ep} signedIn={!!session} />
          ))
        )}
        {episodes.length < total && (
          <div className="flex justify-center pt-4">
            <Button
              variant="secondary"
              onClick={() => setLimit((l) => l + PAGE)}
              disabled={isFetching}
              className="h-11 rounded-full px-6"
            >
              {isFetching ? "Loading…" : "Load more episodes"}
            </Button>
          </div>
        )}
      </section>
    </ArtPage>
  );
}
