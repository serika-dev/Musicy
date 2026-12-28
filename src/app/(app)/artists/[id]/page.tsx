"use client";

import { useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  ChevronRight,
  ExternalLink,
  Music,
  Share,
  User,
  UserPlus,
} from "lucide-react";
import Link from "next/link";
import { artworkUrl } from "@/lib/image-url";
import { useParams, useRouter } from "next/navigation";
import { ArtPage, ArtHero, ArtHeroSkeleton } from "@/components/art-page";
import { GlassButton } from "@/components/glass-button";
import { ShareMenu } from "@/components/share-menu";
import { EmptyState } from "@/components/shared/empty-state";
import { TrackListSkeleton } from "@/components/shared/skeletons";
import { TrackListItem } from "@/components/track-list-item";
import { Button } from "@/components/ui/button";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { type Artist, useArtist } from "@/hooks/useArtists";

export default function ArtistPage() {
  const params = useParams();
  const artistId = params.id as string;

  const queryClient = useQueryClient();
  const { data: artist, isLoading, error } = useArtist(artistId);
  const {
    playTrack,
    isCurrentTrack,
    isPlaying,
    currentTrack,
    togglePlayPause,
    isShuffle,
    toggleShuffle,
  } = useMusicPlayer();
  const router = useRouter();

  // Optimistic follow/unfollow
  const followMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/artists/${artistId}/follow`, {
        method: "POST",
      });
      if (!res.ok) throw new Error("Failed to follow");
      return res.json();
    },
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: ["artist", artistId] });
      const prev = queryClient.getQueryData(["artist", artistId]) as
        | Artist
        | undefined;
      if (prev) {
        queryClient.setQueryData(["artist", artistId], {
          ...prev,
          _count: { ...prev._count, followers: prev._count.followers + 1 },
          isFollowing: true,
        });
      }
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(["artist", artistId], ctx.prev);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["artist", artistId] });
    },
  });

  const unfollowMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/artists/${artistId}/follow`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Failed to unfollow");
      return res.json();
    },
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: ["artist", artistId] });
      const prev = queryClient.getQueryData(["artist", artistId]) as
        | Artist
        | undefined;
      if (prev) {
        queryClient.setQueryData(["artist", artistId], {
          ...prev,
          _count: {
            ...prev._count,
            followers: Math.max(0, prev._count.followers - 1),
          },
          isFollowing: false,
        });
      }
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(["artist", artistId], ctx.prev);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["artist", artistId] });
    },
  });

  // Redirect collaboration artists to /collabs/[id]
  useEffect(() => {
    if (artist?.isCollab) {
      router.replace(`/collabs/${artist.id}`);
    }
  }, [artist?.isCollab, artist?.id, router]);

  if (isLoading) {
    return (
      <div className="space-y-8">
        <ArtHeroSkeleton />
        <TrackListSkeleton count={8} />
      </div>
    );
  }

  if (error || !artist) {
    return (
      <EmptyState
        icon={<Music />}
        title="Artist not found"
        description="This artist doesn't exist or is not available."
        action={<Button onClick={() => window.history.back()}>Go back</Button>}
      />
    );
  }

  if (artist.isCollab) {
    return (
      <div className="space-y-8">
        <div className="h-[40vh] w-full animate-pulse rounded-3xl bg-muted lg:h-[45vh]" />
      </div>
    );
  }

  const topTracks = (artist.tracks || []).slice(0, 5);
  const topAlbums = (artist.albums || []).slice(0, 5);
  const hasMoreTracks = (artist._count.tracks || 0) > 5;
  const hasMoreAlbums = (artist._count.albums || 0) > 5;

  const handlePlayAll = () => {
    if (topTracks.length > 0) {
      playTrack(topTracks[0], topTracks, {
        type: "standalone",
        name: `${artist.name} - Top Tracks`,
      });
    }
  };

  const isArtistPlaying =
    isPlaying &&
    !!currentTrack &&
    !!artist.tracks?.some((t) => t.id === currentTrack.id);

  const handleShuffle = () => {
    if (topTracks.length === 0) return;
    if (!isShuffle) toggleShuffle();
    playTrack(topTracks[Math.floor(Math.random() * topTracks.length)], topTracks, {
      type: "standalone",
      name: `${artist.name} - Top Tracks`,
    });
  };

  return (
    <ArtPage
      artwork={artist.imageUrl}
      menu={{ kind: "artist", id: artist.id }}
      className="relative flex flex-col space-y-6"
    >
      <ArtHero
        title={artist.name}
        artwork={artist.imageUrl}
        meta={[
          artist.verified && "Verified artist",
          `${artist._count.followers.toLocaleString()} ${artist._count.followers === 1 ? "follower" : "followers"}`,
          `${artist._count.tracks} ${artist._count.tracks === 1 ? "track" : "tracks"}`,
        ]}
        isPlaying={isArtistPlaying}
        canPlay={topTracks.length > 0}
        onPlay={isArtistPlaying ? togglePlayPause : handlePlayAll}
        onShuffle={handleShuffle}
        actions={
          <>
            <GlassButton
              filled={!!artist.isFollowing}
              className="lg:w-auto lg:gap-2 lg:px-5"
              aria-pressed={!!artist.isFollowing}
              aria-label={artist.isFollowing ? "Unfollow" : "Follow"}
              disabled={followMutation.isPending || unfollowMutation.isPending}
              onClick={() =>
                artist.isFollowing ? unfollowMutation.mutate() : followMutation.mutate()
              }
            >
              {artist.isFollowing ? <Check strokeWidth={2.6} /> : <UserPlus />}
              <span className="hidden text-sm font-semibold lg:inline">
                {artist.isFollowing ? "Following" : "Follow"}
              </span>
            </GlassButton>
            <ShareMenu
              title={artist.name}
              url={`/artists/${artist.id}`}
              id={artist.id}
              type="artist"
              trigger={
                <GlassButton aria-label="Share">
                  <Share />
                </GlassButton>
              }
            />
            {artist.website && (
              <a
                href={artist.website}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${artist.name}'s website`}
                className="glass-control springy flex size-12 items-center justify-center rounded-full text-[var(--art-accent)] outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <ExternalLink className="size-[1.375rem]" />
              </a>
            )}
          </>
        }
      />

      <div className="lg:py-4">
        <div className="grid grid-cols-1 gap-12 xl:grid-cols-3">
          {/* Popular Tracks + Bio */}
          <div className="xl:col-span-2 space-y-6">
            {/* Popular Tracks - Top 5 */}
            {topTracks.length > 0 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-2xl font-black tracking-tight">Popular</h2>
                  {hasMoreTracks && (
                    <Link
                      href={`/artists/${artist.id}/tracks`}
                      className="flex items-center gap-1 text-xs font-bold text-muted-foreground hover:text-primary transition-colors"
                    >
                      Show all {artist._count.tracks}
                      <ChevronRight className="h-3 w-3" />
                    </Link>
                  )}
                </div>
                <div className="space-y-1">
                  {topTracks.map((track, index) => (
                    <div
                      key={track.id}
                      className="flex items-center group/item hover:bg-white/5 rounded-xl transition-colors pr-2"
                    >
                      <div className="w-10 text-center text-xs font-bold text-muted-foreground group-hover/item:text-foreground transition-colors shrink-0">
                        {index + 1}
                      </div>
                      <div className="flex-1 overflow-hidden">
                        <TrackListItem
                          track={track}
                          isCurrentTrack={isCurrentTrack(track.id)}
                          isPlaying={isCurrentTrack(track.id) && isPlaying}
                          onPlay={() =>
                            playTrack(track, topTracks, {
                              type: "standalone",
                              name: `${artist.name} - Top Tracks`,
                            })
                          }
                          showAddButton={true}
                          className="bg-transparent hover:bg-transparent border-none"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Appears On - Featured Tracks (Top 5) */}
            {artist.featuredInTracks && artist.featuredInTracks.length > 0 && (
              <div className="mt-8 space-y-4">
                <h2 className="text-2xl font-black tracking-tight px-1">Appears On</h2>
                <div className="space-y-1">
                  {artist.featuredInTracks.slice(0, 5).map((track, index) => (
                    <div
                      key={track.id}
                      className="flex items-center group/item hover:bg-white/5 rounded-xl transition-colors pr-2"
                    >
                      <div className="w-10 text-center text-xs font-bold text-muted-foreground group-hover/item:text-foreground transition-colors shrink-0">
                        {index + 1}
                      </div>
                      <div className="flex-1 overflow-hidden">
                        <TrackListItem
                          track={track}
                          isCurrentTrack={isCurrentTrack(track.id)}
                          isPlaying={isCurrentTrack(track.id) && isPlaying}
                          onPlay={() =>
                            playTrack(track, artist.featuredInTracks!, {
                              type: "standalone",
                              name: `${artist.name} - Appears On`,
                            })
                          }
                          showAddButton={true}
                          className="bg-transparent hover:bg-transparent border-none"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Collaborations */}
            {artist.collaborations && artist.collaborations.length > 0 && (
              <div className="mt-8 space-y-4">
                <h2 className="text-2xl font-black tracking-tight px-1">Collaborations</h2>
                <div className="flex flex-wrap gap-3">
                  {artist.collaborations.map((collab) => (
                    <Link
                      key={collab.id}
                      href={`/collabs/${collab.id}`}
                      className="group flex items-center gap-3 p-3 pr-5 rounded-2xl bg-card/20 border border-white/5 hover:bg-card/40 hover:border-primary/20 transition-all"
                    >
                      <div className="w-12 h-12 rounded-xl overflow-hidden bg-muted flex-shrink-0">
                        {collab.imageUrl ? (
                          <img
                            src={artworkUrl(collab.imageUrl, 256)}
                            alt={collab.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-primary/30 to-primary/10">
                            <User className="h-5 w-5 text-primary/60" />
                          </div>
                        )}
                      </div>
                      <div className="flex flex-col">
                        <span className="font-bold text-sm group-hover:text-primary transition-colors">
                          {collab.name}
                        </span>
                        {collab.bio && (
                          <span className="text-[0.6875rem] text-muted-foreground/70 font-medium line-clamp-1 max-w-[12.5rem]">
                            {collab.bio}
                          </span>
                        )}
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {/* Bio Section - Clean */}
            {artist.bio && (
              <div className="mt-8 p-6 lg:p-8 bg-card/20 rounded-2xl border border-white/5">
                <h3 className="text-lg font-black tracking-tight mb-3">About {artist.name}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed line-clamp-4 hover:line-clamp-none transition-all cursor-pointer">
                  {artist.bio}
                </p>
              </div>
            )}
          </div>

          {/* Albums & Side Content */}
          <div className="space-y-12">
            <section className="space-y-6">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-2xl font-black tracking-tight">Albums</h2>
                {hasMoreAlbums && (
                  <Link
                    href={`/artists/${artist.id}/albums`}
                    className="flex items-center gap-1 text-xs font-bold text-muted-foreground hover:text-primary transition-colors"
                  >
                    Show all {artist._count.albums}
                    <ChevronRight className="h-3 w-3" />
                  </Link>
                )}
              </div>
              <div className="grid grid-cols-1 gap-4">
                {topAlbums.map((album) => (
                  <Link
                    key={album.id}
                    href={`/albums/${album.id}`}
                    className="group"
                  >
                    <div className="flex items-center gap-4 p-3 rounded-2xl bg-card/20 border border-white/5 group-hover:bg-card/40 transition-all">
                      <div className="w-16 h-16 lg:w-20 lg:h-20 bg-muted rounded-xl flex-shrink-0 relative overflow-hidden shadow-lg group-hover:scale-105 transition-transform">
                        {album.coverImageUrl ? (
                          <img
                            src={artworkUrl(album.coverImageUrl, 384)}
                            alt={album.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <Music className="h-8 w-8 text-primary/40" />
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="font-bold text-sm lg:text-base truncate group-hover:text-primary transition-colors">
                          {album.title}
                        </h4>
                        <p className="text-[0.6875rem] lg:text-xs text-muted-foreground/80 font-medium">
                          {album.releaseDate
                            ? new Date(album.releaseDate).getFullYear()
                            : "N/A"}{" "}
                          • {album.albumType}
                        </p>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          </div>
        </div>
      </div>
    </ArtPage>
  );
}
