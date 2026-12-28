"use client";

import { Mic } from "lucide-react";
import { useSession } from "next-auth/react";
import { useEffect, useState } from "react";
import { EpisodeRow } from "@/components/podcasts/episode-row";
import { Carousel, CarouselSlide } from "@/components/shared/carousel";
import { EmptyState } from "@/components/shared/empty-state";
import { MediaCard } from "@/components/shared/media-card";
import { PageHeader } from "@/components/shared/page-header";
import { SearchField } from "@/components/shared/search-field";
import { SectionHeader } from "@/components/shared/section-header";
import { MEDIA_GRID, MediaGridSkeleton } from "@/components/shared/skeletons";
import { Button } from "@/components/ui/button";
import { usePodcastLibrary, usePodcasts } from "@/hooks/usePodcasts";
import type { PodcastCard, PodcastEpisodeItem } from "@/lib/podcast-track";

function ShowCard({ show }: { show: PodcastCard }) {
  return (
    <MediaCard
      href={`/podcasts/${show.id}`}
      title={show.title}
      subtitle={show.author || `${show._count.episodes} episodes`}
      imageUrl={show.imageUrl}
      fallback={<Mic className="m-auto size-10 text-muted-foreground" />}
    />
  );
}

function Episodes({
  title,
  subtitle,
  episodes,
}: {
  title: string;
  subtitle?: string;
  episodes: PodcastEpisodeItem[];
}) {
  if (episodes.length === 0) return null;
  return (
    <section>
      <SectionHeader title={title} subtitle={subtitle} />
      <div className="grid gap-x-10 xl:grid-cols-2">
        {episodes.map((ep) => (
          <EpisodeRow key={ep.id} episode={ep} showPodcast signedIn />
        ))}
      </div>
    </section>
  );
}

export default function PodcastsPage() {
  const { data: session } = useSession();
  const [query, setQuery] = useState("");
  const [settled, setSettled] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setSettled(query.trim()), 220);
    return () => clearTimeout(t);
  }, [query]);

  const { data: library } = usePodcastLibrary(!!session);
  const { data: browse, isLoading, isError, refetch } = usePodcasts(settled);
  const mine = settled ? undefined : library;
  const shows = browse?.podcasts ?? [];

  return (
    <div className="space-y-8 pb-6 lg:space-y-12">
      <PageHeader
        title="Podcasts"
        actions={
          <SearchField
            value={query}
            onChange={setQuery}
            label="Search podcasts"
            className="md:w-80"
          />
        }
      />

      <Episodes
        title="Continue listening"
        episodes={(mine?.continueListening ?? []).slice(0, 4)}
      />

      {!!mine?.subscriptions.length && (
        <section className="space-y-4">
          <SectionHeader title="Your shows" />
          <Carousel>
            {mine.subscriptions.map((show) => (
              <CarouselSlide key={show.id}>
                <ShowCard show={show} />
              </CarouselSlide>
            ))}
          </Carousel>
        </section>
      )}

      <Episodes
        title="New episodes"
        subtitle="From the shows you follow"
        episodes={(mine?.latestEpisodes ?? []).slice(0, 10)}
      />

      <section className="space-y-4">
        <SectionHeader
          title={settled ? `Results for “${settled}”` : "All shows"}
        />
        {isLoading ? (
          <MediaGridSkeleton count={12} />
        ) : isError ? (
          <EmptyState
            icon={<Mic />}
            title="Couldn't load podcasts"
            description="Check your connection and try again."
            action={<Button onClick={() => refetch()}>Try again</Button>}
          />
        ) : shows.length === 0 ? (
          <EmptyState
            icon={<Mic />}
            title={settled ? "No podcasts match that" : "No podcasts yet"}
            description={
              settled
                ? "Try another name."
                : "Podcasts added by the Musicy team will show up here."
            }
          />
        ) : (
          <div className={MEDIA_GRID}>
            {shows.map((show) => (
              <ShowCard key={show.id} show={show} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
