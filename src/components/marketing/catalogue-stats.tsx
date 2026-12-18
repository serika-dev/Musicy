"use client";

import { useQuery } from "@tanstack/react-query";
import { Disc3, ListMusic, Mic2, Music2 } from "lucide-react";

interface StatsResponse {
  stats: {
    tracks: number;
    albums: number;
    artists: number;
    playlists: number;
  };
}

const format = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});

/**
 * Live catalogue counts from /api/stats. That endpoint needs a session (or API
 * key), so signed-out visitors simply don't see this strip.
 */
export function CatalogueStats() {
  const { data } = useQuery<StatsResponse>({
    queryKey: ["stats"],
    queryFn: async () => {
      const res = await fetch("/api/stats");
      if (!res.ok) throw new Error("Failed to fetch stats");
      return res.json();
    },
    retry: false,
    staleTime: 5 * 60_000,
  });

  if (!data?.stats) return null;

  const items = [
    { icon: Music2, label: "Tracks", value: data.stats.tracks },
    { icon: Disc3, label: "Albums", value: data.stats.albums },
    { icon: Mic2, label: "Artists", value: data.stats.artists },
    { icon: ListMusic, label: "Public playlists", value: data.stats.playlists },
  ];

  return (
    <section aria-label="Catalogue right now" className="space-y-3">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
        In the catalogue right now
      </p>
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border/60 bg-border/60 sm:grid-cols-4">
        {items.map((item) => (
          <div
            key={item.label}
            className="flex flex-col gap-1 bg-background/90 px-4 py-5 sm:px-6"
          >
            <dt className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <item.icon
                className="h-3.5 w-3.5 text-primary"
                aria-hidden="true"
              />
              {item.label}
            </dt>
            <dd className="text-2xl font-black tabular-nums tracking-tight sm:text-3xl">
              {format.format(item.value)}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
