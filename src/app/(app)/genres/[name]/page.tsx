"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Music, Share } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { useMemo } from "react";
import { toast } from "sonner";
import { ArtHero, ArtHeroSkeleton, ArtPage } from "@/components/art-page";
import { GlassButton } from "@/components/glass-button";
import { EmptyState } from "@/components/shared/empty-state";
import { TrackRows } from "@/components/shared/track-rows";
import { Button } from "@/components/ui/button";
import { useCollection } from "@/hooks/useCollection";
import { genreHref, useGenres } from "@/hooks/useGenres";
import { artworkUrl } from "@/lib/image-url";
import type { Track } from "@/types/track";

interface AlbumSummary {
  id: string;
  title: string;
  coverImageUrl?: string | null;
  artistDisplay?: string | null;
  artist: { id: string; name: string };
}

interface TracksPage {
  tracks: Track[];
  total: number;
  hasMore: boolean;
}

const PAGE = 50;

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res.json();
}

async function share(name: string) {
  const url = `${window.location.origin}${genreHref(name)}`;
  if (navigator.share) {
    // Closing the share sheet rejects too, and needs no message.
    await navigator.share({ title: name, url }).catch(() => {});
    return;
  }
  try {
    await navigator.clipboard.writeText(url);
    toast.success("Link copied");
  } catch {
    toast.error("The link couldn't be copied");
  }
}

export default function GenrePage() {
  const params = useParams<{ name: string }>();
  const name = decodeURIComponent(params.name);
  const query = `genre=${encodeURIComponent(name)}`;
  const { status } = useSession();
  const { data: genres } = useGenres();

  // Songs need an account; albums are open to everyone.
  const songs = useInfiniteQuery({
    queryKey: ["genre-tracks", name],
    queryFn: ({ pageParam }) =>
      getJson<TracksPage>(
        `/api/tracks?${query}&limit=${PAGE}&offset=${pageParam}`,
      ),
    initialPageParam: 0,
    getNextPageParam: (last, pages) =>
      last.hasMore ? pages.length * PAGE : undefined,
    enabled: status === "authenticated",
  });
  const albums = useQuery({
    queryKey: ["genre-albums", name],
    queryFn: () =>
      getJson<{ albums: AlbumSummary[] }>(`/api/albums?${query}&limit=18`),
  });

  const tracks = useMemo(
    () => songs.data?.pages.flatMap((p) => p.tracks) ?? [],
    [songs.data],
  );
  const context = { type: "standalone" as const, name };
  const { playing, play, shuffle } = useCollection(tracks, context);

  const known = genres?.find(
    (g) => g.name.toLowerCase() === name.toLowerCase(),
  );
  const albumList = albums.data?.albums ?? [];
  const cover = known?.covers[0] ?? albumList[0]?.coverImageUrl;
  const total = known?.count ?? songs.data?.pages[0]?.total;

  if (albums.isLoading || status === "loading") return <ArtHeroSkeleton />;

  const nothing =
    albumList.length === 0 && tracks.length === 0 && !songs.isLoading;
  if (nothing) {
    const failed = albums.isError || songs.isError;
    return (
      <EmptyState
        icon={<Music />}
        title={failed ? `${name} didn't load` : `Nothing in ${name} yet`}
        description={
          failed
            ? "Check your connection and try again."
            : "Try one of the other categories."
        }
        action={
          failed ? (
            <Button
              onClick={() => {
                albums.refetch();
                songs.refetch();
              }}
            >
              Try again
            </Button>
          ) : (
            <Button asChild>
              <Link href="/genres">All categories</Link>
            </Button>
          )
        }
      />
    );
  }

  return (
    <ArtPage artwork={cover} menu={null} className="space-y-8">
      <ArtHero
        heading
        title={name}
        artwork={cover}
        tags={["Category"]}
        meta={[
          total !== undefined &&
            `${total.toLocaleString()} ${total === 1 ? "song" : "songs"}`,
          "Most played first",
        ]}
        isPlaying={playing}
        canPlay={tracks.length > 0}
        onPlay={status === "authenticated" ? play : undefined}
        onShuffle={status === "authenticated" ? shuffle : undefined}
        actions={
          <GlassButton aria-label="Share" onClick={() => share(name)}>
            <Share />
          </GlassButton>
        }
      />

      {albumList.length > 0 && (
        <section aria-labelledby="genre-albums">
          <h2 id="genre-albums" className="text-xl font-bold text-white">
            Albums
          </h2>
          <ul className="no-scrollbar -mx-4 mt-3 flex snap-x scroll-px-4 gap-3.5 overflow-x-auto px-4 pb-1 md:-mx-6 md:scroll-px-6 md:px-6 lg:-mx-8 lg:scroll-px-8 lg:gap-5 lg:px-8">
            {albumList.map((album) => (
              <li key={album.id} className="w-36 shrink-0 snap-start lg:w-48">
                <Link
                  href={`/albums/${album.id}`}
                  className="group block rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <span className="flex aspect-square items-center justify-center overflow-hidden rounded-2xl bg-white/10">
                    {album.coverImageUrl ? (
                      // biome-ignore lint/performance/noImgElement: already the optimizer's URL
                      <img
                        src={artworkUrl(album.coverImageUrl, 384)}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105 motion-reduce:transition-none"
                      />
                    ) : (
                      <Music className="size-8 text-white/50" />
                    )}
                  </span>
                  <span className="mt-2 block truncate text-[0.9375rem] font-semibold text-white">
                    {album.title}
                  </span>
                  <span className="block truncate text-[0.8125rem] text-[var(--art-soft)]">
                    {album.artistDisplay || album.artist.name}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="genre-songs">
        <h2 id="genre-songs" className="mb-2 text-xl font-bold text-white">
          Songs
        </h2>
        {status !== "authenticated" ? (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white/[0.07] p-5">
            <p className="text-white">Log in to play the songs in {name}.</p>
            <Button asChild className="rounded-full">
              <Link href="/login">Log in</Link>
            </Button>
          </div>
        ) : (
          <>
            <TrackRows tracks={tracks} context={context} numbered />
            {songs.hasNextPage && (
              <button
                type="button"
                onClick={() => songs.fetchNextPage()}
                disabled={songs.isFetchingNextPage}
                className="springy mt-4 min-h-11 cursor-pointer rounded-full bg-white/10 px-5 text-sm font-semibold text-white outline-none transition-colors hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white disabled:opacity-60"
              >
                {songs.isFetchingNextPage ? "Loading" : "Show more songs"}
              </button>
            )}
          </>
        )}
      </section>
    </ArtPage>
  );
}
