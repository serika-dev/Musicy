"use client";

import { Play } from "lucide-react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useEffect, useState } from "react";
import { AlbumSpotlight } from "@/components/album-spotlight";
import { HomeSkeleton } from "@/components/home/home-skeleton";
import { LandingPage } from "@/components/landing/landing-page";
import { useContextMenu } from "@/components/context-menu/context-menu-provider";
import { ArtistCard } from "@/components/shared/artist-card";
import { DailyMixes } from "@/components/daily-mixes";
import { FeaturedPlaylists } from "@/components/featured-playlists";
import { HomeContinueEpisodes, HomePodcasts } from "@/components/home-podcasts";
import { QuickAccess } from "@/components/quick-access";
import { Carousel, CarouselSlide } from "@/components/shared/carousel";
import { MediaCard } from "@/components/shared/media-card";
import { SectionHeader } from "@/components/shared/section-header";
import { NewReleasesCards } from "@/components/new-releases-cards";
import { Button } from "@/components/ui/button";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { useFollowedArtists } from "@/hooks/useFollowedArtists";
import { type RecentlyPlayedItem, useUserFeed } from "@/hooks/useUserFeed";

const ALBUM_TYPE_LABEL: Record<string, string> = {
  ALBUM: "Album",
  EP: "EP",
  SINGLE: "Single",
  COMPILATION: "Compilation",
  MIXTAPE: "Mixtape",
};

export default function Home() {
  const { data: session, status } = useSession();
  const [greeting, setGreeting] = useState("");
  const { data: feedData } = useUserFeed();
  const { data: followedArtistsData } = useFollowedArtists(12, 0);
  const { playTrack } = useMusicPlayer();
  const { openMenu } = useContextMenu();

  useEffect(() => {
    const updateGreeting = () => {
      const hour = new Date().getHours();
      const name = session?.user?.name?.split(" ")[0] || "there";
      let baseGreeting = "Good afternoon";

      if (hour < 5) baseGreeting = "Good night";
      else if (hour < 12) baseGreeting = "Good morning";
      else if (hour < 18) baseGreeting = "Good afternoon";
      else baseGreeting = "Good evening";

      setGreeting(`${baseGreeting}, ${name}`);
    };

    updateGreeting();
    const interval = setInterval(updateGreeting, 60000); // Check every minute
    return () => clearInterval(interval);
  }, [session]);

  const handlePlayAlbum = (e: React.MouseEvent, albumId: string) => {
    e.preventDefault();
    e.stopPropagation();
    // This is a shortcut. A proper implementation would fetch the album tracks first.
    // However, since we're already on the homepage, we can use a redirect or
    // better yet, trigger a fetch and play.
    fetch(`/api/albums/${albumId}`)
      .then((r) => r.json())
      .then((album) => {
        if (album.tracks && album.tracks.length > 0) {
          playTrack(album.tracks[0], album.tracks, {
            type: "album",
            id: album.id,
            name: album.title,
          });
        }
      });
  };

  /** Play an album from the track the user was last on. */
  const resumeAlbum = async (albumId: string, trackId: string) => {
    const res = await fetch(`/api/albums/${albumId}`);
    if (!res.ok) return;
    const album = await res.json();
    if (!album.tracks?.length) return;
    const start =
      album.tracks.find((t: { id: string }) => t.id === trackId) ??
      album.tracks[0];
    playTrack(start, album.tracks, {
      type: "album",
      id: album.id,
      name: album.title,
    });
  };

  if (session) {
    // The spotlight draws from catalogue-wide new releases (not just followed
    // artists), capped at one album per artist so a prolific artist's bulk
    // uploads don't own the whole banner. Falls back to followed albums.
    const spotlightAlbums = (() => {
      const pool = (feedData?.newReleases ?? []).filter((a) => a.coverImageUrl);
      const perArtist = new Map<string, number>();
      const picked: typeof pool = [];
      for (const album of pool) {
        const artistId = album.artist?.id ?? "none";
        const used = perArtist.get(artistId) ?? 0;
        if (used >= 1) continue;
        perArtist.set(artistId, used + 1);
        picked.push(album);
        if (picked.length >= 12) break;
      }
      if (picked.length < 3) {
        const followed = (feedData?.followedAlbums ?? []).filter(
          (a) => a.coverImageUrl
        );
        const perFollowedArtist = new Map<string, number>();
        for (const album of followed) {
          if (picked.length >= 6) break;
          const artistId = album.artist?.id ?? "none";
          if (perFollowedArtist.has(artistId)) continue;
          perFollowedArtist.set(artistId, 1);
          picked.push(album);
        }
      }
      return picked;
    })();

    const spotlightAlbum = spotlightAlbums[0];

    const followedArtists = followedArtistsData?.artists || [];
    const recentlyPlayed = feedData?.recentlyPlayed || [];
    // Album plays come back grouped as one album entry; older API responses
    // only have recentlyPlayed, so treat each of those as a track.
    const recentItems: RecentlyPlayedItem[] =
      feedData?.recentlyPlayedItems ??
      recentlyPlayed.map((track) => ({ type: "track" as const, track }));
    const jumpBackIn = recentItems.slice(0, 12).map((item) => {
      const stop = (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
      };
      if (item.type === "album") {
        const { album } = item;
        return {
          key: `album-${album.id}`,
          href: `/albums/${album.id}`,
          title: album.title,
          badge: ALBUM_TYPE_LABEL[album.albumType] ?? "Album",
          subtitle: album.artist.name,
          artists: album,
          subtitleHref: `/artists/${album.artist.id}`,
          imageUrl: album.coverImageUrl ?? undefined,
          play: (e: React.MouseEvent) => {
            stop(e);
            resumeAlbum(album.id, item.lastTrackId);
          },
          menu: (e: React.MouseEvent) =>
            openMenu(e, { kind: "album", id: album.id }, { recentKey: `album:${album.id}` }),
        };
      }
      const { track } = item;
      return {
        key: `track-${track.id}`,
        href: `/tracks/${track.id}`,
        title: track.title,
        badge: undefined,
        subtitle: track.artist?.name,
        artists: track,
        subtitleHref: track.artist ? `/artists/${track.artist.id}` : undefined,
        imageUrl: track.album?.coverImageUrl || track.coverImageUrl,
        play: (e: React.MouseEvent) => {
          stop(e);
          playTrack(track);
        },
        menu: (e: React.MouseEvent) =>
          openMenu(e, { kind: "track", id: track.id, track }, { recentKey: `track:${track.id}` }),
      };
    });
    const topArtists = feedData?.topArtists || [];
    const recommendedArtists = feedData?.recommendedArtists || [];

    return (
      <div className="space-y-9 pb-6 md:space-y-11">
        {/* Featured Hero Spotlight - Full Bleed Top Banner */}
        {(spotlightAlbum || (feedData?.followedAlbums && feedData.followedAlbums.length > 0)) && (
          <section className="-mx-4 -mt-4 md:-mx-6 md:-mt-6 lg:-mx-8 lg:-mt-6">
            <AlbumSpotlight
              album={spotlightAlbum as any}
              albums={spotlightAlbums as any}
            />
          </section>
        )}

        {/* Greeting + Quick Access Grid */}
        <section className="space-y-4">
          <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
            {greeting || "\u00a0"}
          </h1>
          <QuickAccess />
        </section>

        {/* Jump Back In - Recently Played */}
        {jumpBackIn.length > 0 && (
          <section className="space-y-4 md:space-y-6">
            <SectionHeader title="Jump back in" />
            {jumpBackIn.length === 1 ? (
              <section
                aria-label="Last played"
                onContextMenu={jumpBackIn[0].menu}
                className="group flex items-center justify-between gap-4 rounded-lg bg-foreground/[0.06] p-3 transition-colors hover:bg-foreground/[0.1] sm:p-4"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="relative h-16 w-16 flex-shrink-0 overflow-hidden rounded-md shadow-lg shadow-black/40 sm:h-20 sm:w-20">
                    <img
                      src={jumpBackIn[0].imageUrl || "/placeholder-album.png"}
                      alt={jumpBackIn[0].title}
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      aria-label={`Play ${jumpBackIn[0].title}`}
                      onClick={jumpBackIn[0].play}
                      className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <Play className="w-8 h-8 fill-white text-white" />
                    </button>
                  </div>
                  <div className="min-w-0 space-y-1">
                    <span className="text-xs font-medium text-muted-foreground">
                      {jumpBackIn[0].badge ? `${jumpBackIn[0].badge} · Last played` : "Last played"}
                    </span>
                    <h3 className="font-bold text-base sm:text-lg text-foreground truncate">
                      <Link href={jumpBackIn[0].href} className="hover:underline">
                        {jumpBackIn[0].title}
                      </Link>
                    </h3>
                    <p className="text-xs sm:text-sm text-muted-foreground truncate">
                      {jumpBackIn[0].subtitle}
                    </p>
                  </div>
                </div>
                <Button
                  className="h-10 shrink-0 rounded-full px-5 font-semibold hover:scale-105 hover:bg-primary"
                  onClick={jumpBackIn[0].play}
                >
                  <Play className="mr-2 h-4 w-4 fill-current shrink-0" />
                  Resume
                </Button>
              </section>
            ) : (
              <Carousel>
                {jumpBackIn.map((item) => (
                  <CarouselSlide key={item.key}>
                    <MediaCard
                      href={item.href}
                      title={item.title}
                      badge={item.badge}
                      subtitle={item.subtitle}
                      subtitleHref={item.subtitleHref}
                      artists={item.artists}
                      imageUrl={item.imageUrl}
                      onPlay={item.play}
                      onContextMenu={item.menu}
                    />
                  </CarouselSlide>
                ))}
              </Carousel>
            )}
          </section>
        )}

        {/* Podcast episodes in progress */}
        <HomeContinueEpisodes />

        {/* New from Followed Artists */}
        {feedData && feedData.followedAlbums.length > 0 && (
          <section className="space-y-4 md:space-y-6">
            <SectionHeader
              title="New from artists you follow"
              href="/albums"
            />
            <Carousel>
              {feedData.followedAlbums.slice(0, 12).map((album) => (
                <CarouselSlide key={album.id}>
                  <MediaCard
                    href={`/albums/${album.id}`}
                    title={album.title}
                    subtitle={album.artist.name}
                    artists={album}
                    subtitleHref={`/artists/${album.artist.id}`}
                    imageUrl={album.coverImageUrl}
                    badge={
                      album.albumType === "SINGLE"
                        ? "Single"
                        : album.albumType === "EP"
                          ? "EP"
                          : "Album"
                    }
                    onPlay={(e) => handlePlayAlbum(e, album.id)}
                  />
                </CarouselSlide>
              ))}
            </Carousel>
          </section>
        )}

        {/* Recommended for You - Card carousel */}
        {feedData && feedData.recommendedTracks.length > 0 && (
          <section className="space-y-4 md:space-y-6">
            <SectionHeader title="Made for you" subtitle="Songs we think you'll love" href="/tracks" />
            <Carousel>
              {feedData.recommendedTracks.slice(0, 12).map((track) => (
                <CarouselSlide key={track.id}>
                  <MediaCard
                    href={`/tracks/${track.id}`}
                    title={track.title}
                    subtitle={track.artist?.name}
                    subtitleHref={track.artist ? `/artists/${track.artist.id}` : undefined}
                    imageUrl={track.album?.coverImageUrl || track.coverImageUrl}
                    onPlay={(e) => { e.preventDefault(); e.stopPropagation(); playTrack(track); }}
                  />
                </CarouselSlide>
              ))}
            </Carousel>
          </section>
        )}

        {/* Daily Mixes */}
        <section className="space-y-4 md:space-y-6">
          <SectionHeader title="Your daily mixes" href="/daily-mixes" />
          <DailyMixes />
        </section>

        {/* Your Top Artists */}
        {topArtists.length > 0 && (
          <section className="space-y-4 md:space-y-6">
            <SectionHeader title="Your top artists" href="/artists" />
            <Carousel>
              {topArtists.map((artist) => (
                <CarouselSlide key={artist.id}>
                  <ArtistCard id={artist.id} name={artist.name} imageUrl={artist.imageUrl} subtitle={`${artist._count.tracks} tracks`} />
                </CarouselSlide>
              ))}
            </Carousel>
          </section>
        )}

        {/* Artists We Think You'll Like */}
        {recommendedArtists.length > 0 && (
          <section className="space-y-4 md:space-y-6">
            <SectionHeader title="Artists you might like" href="/artists" />
            <Carousel>
              {recommendedArtists.map((artist) => (
                <CarouselSlide key={artist.id}>
                  <ArtistCard id={artist.id} name={artist.name} imageUrl={artist.imageUrl} subtitle={`${artist._count.tracks} tracks`} />
                </CarouselSlide>
              ))}
            </Carousel>
          </section>
        )}

        {/* Discover Albums (matching liked genres) */}
        {feedData && feedData.discoverAlbums.length > 0 && (
          <section className="space-y-4 md:space-y-6">
            <SectionHeader
              title="More to explore"
              subtitle="Based on your listening taste"
              href="/albums"
            />
            <Carousel>
              {feedData.discoverAlbums.slice(0, 12).map((album) => (
                <CarouselSlide key={album.id}>
                  <MediaCard
                    href={`/albums/${album.id}`}
                    title={album.title}
                    subtitle={album.artist.name}
                    artists={album}
                    subtitleHref={`/artists/${album.artist.id}`}
                    imageUrl={album.coverImageUrl}
                    badge="Album"
                    onPlay={(e) => handlePlayAlbum(e, album.id)}
                  />
                </CarouselSlide>
              ))}
            </Carousel>
          </section>
        )}

        {/* Followed Artists */}
        {followedArtists.length > 0 && (
          <section className="space-y-4 md:space-y-6">
            <SectionHeader title="Artists you follow" href="/artists" />
            <Carousel>
              {followedArtists.map((artist) => (
                <CarouselSlide key={artist.id}>
                  <ArtistCard id={artist.id} name={artist.name} imageUrl={artist.imageUrl} />
                </CarouselSlide>
              ))}
            </Carousel>
          </section>
        )}

        {/* Podcasts */}
        <HomePodcasts />

        {/* Community Playlists */}
        <section className="space-y-4 md:space-y-6">
          <SectionHeader title="Community playlists" href="/playlists" />
          <FeaturedPlaylists />
        </section>

        {/* New Releases - Card carousel */}
        <section className="space-y-4 md:space-y-6">
          <SectionHeader title="New releases" href="/tracks" />
          <NewReleasesCards />
        </section>
      </div>
    );
  }

  // Signed out: the landing page. While the session is still unknown, the
  // signed-in home's shape instead, so signed-in listeners never see the
  // landing flash by.
  if (status !== "unauthenticated") return <HomeSkeleton />;
  return <LandingPage />;
}
