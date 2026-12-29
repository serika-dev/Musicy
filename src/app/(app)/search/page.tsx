"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  Blend,
  Disc3,
  ListMusic,
  Mic,
  Mic2,
  Music,
  Search,
  Clock3,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { type ReactNode, Suspense, useEffect, useRef, useState } from "react";
import { ArtistCard } from "@/components/shared/artist-card";
import { Chips } from "@/components/shared/chips";
import { EmptyState } from "@/components/shared/empty-state";
import { GenreTile } from "@/components/shared/genre-tile";
import { MediaCard } from "@/components/shared/media-card";
import { SearchField } from "@/components/shared/search-field";
import { SectionHeader } from "@/components/shared/section-header";
import { MEDIA_GRID, TrackListSkeleton } from "@/components/shared/skeletons";
import { TrackRows } from "@/components/shared/track-rows";
import { Button } from "@/components/ui/button";
import { useGenres } from "@/hooks/useGenres";
import { usePlayAlbum } from "@/hooks/usePlayAlbum";
import { usePlayPlaylist } from "@/hooks/usePlayPlaylist";
import { albumLabel } from "@/lib/album-label";
import type { PodcastCard } from "@/lib/podcast-track";
import { setSearchQuery, useSearchQuery } from "@/lib/search-query";
import { cn } from "@/lib/utils";
import type { Track } from "@/types/track";

interface Results {
  tracks: Track[];
  artists: { id: string; name: string; imageUrl?: string }[];
  albums: {
    id: string;
    title: string;
    albumType?: string;
    coverImageUrl?: string;
    artist?: { id: string; name: string };
  }[];
  playlists: { id: string; name: string; coverImageUrl?: string }[];
  podcasts: PodcastCard[];
}

const SOURCES: [keyof Results, string][] = [
  ["tracks", "/api/tracks?limit=20&search="],
  ["artists", "/api/artists?limit=12&search="],
  ["albums", "/api/albums?limit=12&search="],
  ["playlists", "/api/playlists?limit=12&search="],
  ["podcasts", "/api/podcasts?limit=12&q="],
];

function useResults(query: string) {
  return useQuery({
    queryKey: ["search", query],
    queryFn: async ({ signal }): Promise<Results> => {
      const found = await Promise.all(
        SOURCES.map(async ([key, url]) => {
          const res = await fetch(url + encodeURIComponent(query), { signal });
          return res.ok ? ((await res.json())[key] ?? []) : null;
        }),
      );
      if (found.every((f) => f === null)) throw new Error("Search failed");
      return Object.fromEntries(
        SOURCES.map(([key], i) => [key, found[i] ?? []]),
      ) as unknown as Results;
    },
    enabled: !!query,
    staleTime: 60_000,
    // The last results stay up while the next ones load.
    placeholderData: keepPreviousData,
  });
}

function useDebounced(value: string, ms: number) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

const DESTINATIONS = [
  { name: "New songs", icon: Clock3, href: "/tracks" },
  { name: "Albums", icon: Disc3, href: "/albums" },
  { name: "Artists", icon: Mic2, href: "/artists" },
  { name: "Playlists", icon: ListMusic, href: "/playlists" },
  { name: "Daily mixes", icon: Blend, href: "/daily-mixes" },
  { name: "Podcasts", icon: Mic, href: "/podcasts" },
];

function Browse() {
  const { data: genres, isLoading } = useGenres();
  return (
    <div className="space-y-8">
      <nav aria-label="Browse the library">
        <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
          {DESTINATIONS.map((d) => (
            <li key={d.href}>
              <Link
                href={d.href}
                className="springy flex h-14 items-center gap-3 rounded-2xl bg-foreground/[0.09] px-4 text-[0.9375rem] font-bold outline-none transition-colors hover:bg-foreground/[0.15] focus-visible:ring-2 focus-visible:ring-white"
              >
                <d.icon aria-hidden="true" className="size-5 text-primary" />
                {d.name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {(isLoading || !!genres?.length) && (
        <section className="space-y-4">
          <SectionHeader title="Categories" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 lg:gap-4 2xl:grid-cols-5">
            {isLoading
              ? Array.from({ length: 12 }, (_, i) => (
                  <div
                    // biome-ignore lint/suspicious/noArrayIndexKey: fixed placeholders
                    key={i}
                    className={cn(
                      "animate-pulse rounded-[1.375rem] bg-foreground/[0.07]",
                      i === 0
                        ? "col-span-2 aspect-[2/1] sm:row-span-2 sm:aspect-auto"
                        : "aspect-[4/3]",
                    )}
                  />
                ))
              : genres?.map((genre, i) => (
                  <GenreTile
                    key={genre.name}
                    genre={genre}
                    large={i === 0}
                    className={i === 0 ? "col-span-2 sm:row-span-2" : undefined}
                  />
                ))}
          </div>
        </section>
      )}
    </div>
  );
}

type Kind = "all" | keyof Results;

const KINDS: { value: keyof Results; label: string }[] = [
  { value: "tracks", label: "Songs" },
  { value: "artists", label: "Artists" },
  { value: "albums", label: "Albums" },
  { value: "playlists", label: "Playlists" },
  { value: "podcasts", label: "Podcasts" },
];

function ResultList({ results, query }: { results: Results; query: string }) {
  const [picked, setPicked] = useState<Kind>("all");
  const playAlbum = usePlayAlbum();
  const playPlaylist = usePlayPlaylist();
  const available = KINDS.filter((k) => results[k.value].length > 0);
  // The chosen kind may have nothing for the next words typed.
  const kind = available.some((k) => k.value === picked) ? picked : "all";
  const all = kind === "all";

  const shown: Record<keyof Results, ReactNode> = {
    tracks: (
      <TrackRows
        tracks={results.tracks}
        limit={all ? 5 : undefined}
        context={{ type: "standalone", name: `Search: ${query}` }}
      />
    ),
    artists: (
      <div className="grid grid-cols-3 gap-x-4 gap-y-5 sm:grid-cols-4 lg:grid-cols-6 lg:gap-x-6">
        {results.artists.slice(0, all ? 6 : undefined).map((a) => (
          <ArtistCard
            key={a.id}
            id={a.id}
            name={a.name}
            imageUrl={a.imageUrl}
            subtitle=""
          />
        ))}
      </div>
    ),
    albums: (
      <div className={MEDIA_GRID}>
        {results.albums.slice(0, all ? 6 : undefined).map((a) => (
          <MediaCard
            key={a.id}
            href={`/albums/${a.id}`}
            title={a.title}
            badge={albumLabel(a.albumType)}
            subtitle={a.artist?.name}
            artists={a.artist ? a : undefined}
            imageUrl={a.coverImageUrl}
            onPlay={() => playAlbum(a.id)}
          />
        ))}
      </div>
    ),
    playlists: (
      <div className={MEDIA_GRID}>
        {results.playlists.slice(0, all ? 6 : undefined).map((p) => (
          <MediaCard
            key={p.id}
            href={`/playlists/${p.id}`}
            title={p.name}
            subtitle="Playlist"
            imageUrl={p.coverImageUrl}
            onPlay={() => playPlaylist(p.id, p.name)}
          />
        ))}
      </div>
    ),
    podcasts: (
      <div className={MEDIA_GRID}>
        {results.podcasts.slice(0, all ? 6 : undefined).map((p) => (
          <MediaCard
            key={p.id}
            href={`/podcasts/${p.id}`}
            title={p.title}
            subtitle={p.author || "Podcast"}
            imageUrl={p.imageUrl}
          />
        ))}
      </div>
    ),
  };

  return (
    <div className="space-y-8">
      <Chips
        label="Kind of result"
        value={kind}
        onChange={setPicked}
        options={[{ value: "all", label: "All" }, ...available]}
      />
      {available
        .filter((k) => all || k.value === kind)
        .map((k) => (
          <section key={k.value} className="space-y-3">
            <SectionHeader
              title={k.label}
              action={
                all &&
                results[k.value].length > (k.value === "tracks" ? 5 : 6) && (
                  <button
                    type="button"
                    onClick={() => setPicked(k.value)}
                    aria-label={`Show all ${k.label.toLowerCase()}`}
                    className="-my-2 min-h-11 shrink-0 cursor-pointer rounded text-sm font-semibold text-muted-foreground outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-foreground/70"
                  >
                    Show all
                  </button>
                )
              }
            />
            {shown[k.value]}
          </section>
        ))}
    </div>
  );
}

function SearchPageContent() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const inAddress = useSearchParams().get("q") ?? "";
  const typed = useSearchQuery();
  const query = useDebounced(typed.trim(), 180);
  const { data, isError, refetch } = useResults(query);
  const written = useRef<string | null>(null);

  useEffect(() => {
    if (status === "unauthenticated") router.push("/login");
  }, [status, router]);

  // Opened with, or gone back to, a search in the address.
  useEffect(() => {
    if (inAddress === written.current) return;
    written.current = inAddress;
    setSearchQuery(inAddress);
  }, [inAddress]);
  // And the address follows the typing, without a history entry per letter.
  useEffect(() => {
    if (written.current === null || written.current === query) return;
    written.current = query;
    window.history.replaceState(
      null,
      "",
      query ? `/search?q=${encodeURIComponent(query)}` : "/search",
    );
  }, [query]);
  useEffect(
    () => () => {
      written.current = null;
      setSearchQuery("");
    },
    [],
  );

  if (status === "unauthenticated" || (!session && status !== "loading"))
    return null;

  const found =
    data && Object.values(data).some((list: unknown[]) => list.length > 0);

  return (
    <div className="space-y-6 pb-6 lg:space-y-8">
      <div className="space-y-4">
        <h1 className="pt-2 text-[2.125rem] font-black leading-[1.05] tracking-tight sm:text-5xl lg:pt-8 lg:text-6xl">
          Search
        </h1>
        {/* From tablets up the same box is in the top bar. */}
        <SearchField
          value={typed}
          onChange={setSearchQuery}
          label="Songs, artists, albums, podcasts"
          className="md:hidden"
        />
      </div>

      <div aria-live="polite" className="sr-only">
        {query && data && (found ? "Results updated" : "No results")}
      </div>

      {!typed.trim() ? (
        <Browse />
      ) : isError ? (
        <EmptyState
          icon={<Search />}
          title="Search isn't answering"
          description="Check your connection and try again."
          action={<Button onClick={() => refetch()}>Try again</Button>}
        />
      ) : !data ? (
        <TrackListSkeleton count={8} />
      ) : found ? (
        <ResultList results={data} query={query} />
      ) : (
        <EmptyState
          icon={<Search />}
          title={`Nothing found for “${query || typed.trim()}”`}
          description="Check the spelling, or try fewer words."
        />
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<TrackListSkeleton count={8} />}>
      <SearchPageContent />
    </Suspense>
  );
}
