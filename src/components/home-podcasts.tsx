"use client";

import { Mic } from "lucide-react";
import { Carousel, CarouselSlide } from "@/components/shared/carousel";
import { MediaCard } from "@/components/shared/media-card";
import { SectionHeader } from "@/components/shared/section-header";
import { usePodcastLibrary, usePodcasts } from "@/hooks/usePodcasts";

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
    <section className="space-y-3 lg:space-y-4">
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
              fallback={<Mic className="m-auto size-10 text-muted-foreground" />}
            />
          </CarouselSlide>
        ))}
      </Carousel>
    </section>
  );
}
