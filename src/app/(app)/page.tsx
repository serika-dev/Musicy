"use client";

import { useSession } from "next-auth/react";
import { type ComponentProps, useMemo, useState } from "react";
import { AlbumSpotlight } from "@/components/album-spotlight";
import { DailyMixes } from "@/components/daily-mixes";
import { FeaturedPlaylists } from "@/components/featured-playlists";
import {
  DiscoverAlbums,
  FollowedArtists,
  RecommendedArtists,
  RecommendedSongs,
  TopArtists,
} from "@/components/home/feed-sections";
import type { HomeFilter } from "@/components/home/filter-chips";
import { HomeHeader } from "@/components/home/home-header";
import { HomeSkeleton } from "@/components/home/home-skeleton";
import { JumpBackIn } from "@/components/home/jump-back-in";
import { Landing } from "@/components/home/landing";
import {
  HomeContinueEpisodes,
  HomeLatestEpisodes,
  HomePodcasts,
  HomePodcastsEmpty,
} from "@/components/home-podcasts";
import { NewReleasesCards } from "@/components/new-releases-cards";
import { Skeleton } from "@/components/ui/skeleton";
import { useUserFeed } from "@/hooks/useUserFeed";

type SpotlightAlbums = NonNullable<
  ComponentProps<typeof AlbumSpotlight>["albums"]
>;

export default function Home() {
  const { data: session, status } = useSession();

  // Only a session we know is missing gets the landing page. While it's still
  // being read, show the signed-in home's skeleton: signed-in listeners are
  // the common case, and flashing the landing at them is jarring.
  if (status === "unauthenticated") return <Landing />;
  if (status === "loading" || !session) return <HomeSkeleton />;

  return <SignedInHome name={session.user?.name} />;
}

function SignedInHome({ name }: { name?: string | null }) {
  const [filter, setFilter] = useState<HomeFilter>("all");
  const { data: feed, isLoading: feedLoading } = useUserFeed();

  // The spotlight draws from catalogue-wide new releases (not just followed
  // artists), capped at one album per artist so a prolific artist's bulk
  // uploads don't own the whole banner. Falls back to followed albums.
  const spotlightAlbums = useMemo(() => {
    const pool = (feed?.newReleases ?? []).filter((a) => a.coverImageUrl);
    const usedArtists = new Set<string>();
    const picked: typeof pool = [];
    for (const album of pool) {
      const artistId = album.artist?.id ?? "none";
      if (usedArtists.has(artistId)) continue;
      usedArtists.add(artistId);
      picked.push(album);
      if (picked.length >= 12) break;
    }
    if (picked.length < 3) {
      const followedArtists = new Set<string>();
      for (const album of (feed?.followedAlbums ?? []).filter(
        (a) => a.coverImageUrl,
      )) {
        if (picked.length >= 6) break;
        const artistId = album.artist?.id ?? "none";
        if (
          followedArtists.has(artistId) ||
          picked.some((p) => p.id === album.id)
        )
          continue;
        followedArtists.add(artistId);
        picked.push(album);
      }
    }
    // The feed's album is a lighter shape; the spotlight loads the full one.
    return picked as unknown as SpotlightAlbums;
  }, [feed]);

  const showMusic = filter !== "podcasts";
  const showPodcasts = filter !== "music";
  const podcastsOnly = filter === "podcasts";

  return (
    // `isolate` keeps the header's artwork wash behind the page's content.
    <div className="relative isolate space-y-8 pb-6 md:space-y-10">
      <HomeHeader
        name={name}
        filter={filter}
        onFilterChange={setFilter}
        feed={feed}
        feedLoading={feedLoading}
      />

      {showMusic && (
        <>
          <JumpBackIn feed={feed} loading={feedLoading} />
          <DailyMixes />
          {feedLoading ? (
            <Skeleton className="h-[14.5rem] rounded-xl sm:h-[15rem] lg:h-[17rem]" />
          ) : (
            spotlightAlbums.length > 0 && (
              <AlbumSpotlight
                album={spotlightAlbums[0]}
                albums={spotlightAlbums}
              />
            )
          )}
          <NewReleasesCards
            followed={feed?.followedAlbums}
            followedLoading={feedLoading}
          />
        </>
      )}

      {showPodcasts && (
        <>
          <HomeContinueEpisodes skeleton={podcastsOnly} />
          {podcastsOnly && <HomeLatestEpisodes skeleton />}
          <HomePodcasts skeleton={podcastsOnly} />
          {podcastsOnly && <HomePodcastsEmpty />}
        </>
      )}

      {showMusic && (
        <>
          <TopArtists feed={feed} loading={feedLoading} />
          <FollowedArtists />
          <RecommendedSongs feed={feed} loading={feedLoading} />
          <DiscoverAlbums feed={feed} />
          <RecommendedArtists feed={feed} />
          <FeaturedPlaylists />
        </>
      )}
    </div>
  );
}
