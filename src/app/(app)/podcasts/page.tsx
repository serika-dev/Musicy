"use client";

import { Mic, Search } from "lucide-react";
import { useSession } from "next-auth/react";
import { useEffect, useState } from "react";
import { EpisodeRow } from "@/components/podcasts/episode-row";
import { Carousel, CarouselSlide } from "@/components/shared/carousel";
import { EmptyState } from "@/components/shared/empty-state";
import { MediaCard } from "@/components/shared/media-card";
import { SectionHeader } from "@/components/shared/section-header";
import { Input } from "@/components/ui/input";
import { usePodcastLibrary, usePodcasts } from "@/hooks/usePodcasts";
import type { PodcastCard } from "@/lib/podcast-track";

function podcastSubtitle(p: PodcastCard) {
  return p.author || `${p._count.episodes} episodes`;
}

export default function PodcastsPage() {
  const { data: session } = useSession();
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 250);
    return () => clearTimeout(t);
  }, [query]);

  const { data: library } = usePodcastLibrary(!!session);
  const { data: browse, isLoading } = usePodcasts(debounced);

  const subscriptions = library?.subscriptions ?? [];
  const continueListening = library?.continueListening ?? [];
  const latest = (library?.latestEpisodes ?? []).slice(0, 10);
  const all = browse?.podcasts ?? [];

  return (
    <div className="space-y-9 pb-6 md:space-y-11">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
          Podcasts
        </h1>
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search podcasts"
            aria-label="Search podcasts"
            className="h-10 rounded-full bg-secondary pl-9"
          />
        </div>
      </header>

      {!debounced && continueListening.length > 0 && (
        <section className="space-y-2">
          <SectionHeader title="Continue listening" />
          <div>
            {continueListening.slice(0, 4).map((ep) => (
              <EpisodeRow
                key={ep.id}
                episode={ep}
                showPodcast
                signedIn={!!session}
              />
            ))}
          </div>
        </section>
      )}

      {!debounced && subscriptions.length > 0 && (
        <section className="space-y-4 md:space-y-6">
          <SectionHeader title="Your shows" />
          <Carousel>
            {subscriptions.map((p) => (
              <CarouselSlide key={p.id}>
                <MediaCard
                  href={`/podcasts/${p.id}`}
                  title={p.title}
                  subtitle={podcastSubtitle(p)}
                  imageUrl={p.imageUrl}
                  fallback={<Mic className="h-10 w-10 text-muted-foreground" />}
                />
              </CarouselSlide>
            ))}
          </Carousel>
        </section>
      )}

      {!debounced && latest.length > 0 && (
        <section className="space-y-2">
          <SectionHeader
            title="New episodes"
            subtitle="From the shows you follow"
          />
          <div>
            {latest.map((ep) => (
              <EpisodeRow
                key={ep.id}
                episode={ep}
                showPodcast
                signedIn={!!session}
              />
            ))}
          </div>
        </section>
      )}

      <section className="space-y-4 md:space-y-6">
        <SectionHeader
          title={debounced ? `Results for “${debounced}”` : "All podcasts"}
        />
        {isLoading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {Array.from({ length: 6 }).map((_, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: static skeletons
              <div key={i} className="animate-pulse space-y-2">
                <div className="aspect-square rounded-lg bg-muted" />
                <div className="h-4 w-3/4 rounded bg-muted" />
              </div>
            ))}
          </div>
        ) : all.length === 0 ? (
          <EmptyState
            icon={<Mic />}
            title={debounced ? "No podcasts match that" : "No podcasts yet"}
            description={
              debounced
                ? "Try another name."
                : "Podcasts added by the Musicy team will show up here."
            }
          />
        ) : (
          <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {all.map((p) => (
              <MediaCard
                key={p.id}
                href={`/podcasts/${p.id}`}
                title={p.title}
                subtitle={podcastSubtitle(p)}
                imageUrl={p.imageUrl}
                fallback={<Mic className="h-10 w-10 text-muted-foreground" />}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
