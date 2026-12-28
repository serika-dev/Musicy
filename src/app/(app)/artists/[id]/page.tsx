"use client";

import { useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  ExternalLink,
  Music,
  Share,
  UserPlus,
} from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { ArtPage, ArtHero, ArtHeroSkeleton } from "@/components/art-page";
import { GlassButton } from "@/components/glass-button";
import { ShareMenu } from "@/components/share-menu";
import { EmptyState } from "@/components/shared/empty-state";
import { MediaCard } from "@/components/shared/media-card";
import { MoreText } from "@/components/shared/more-text";
import { SectionHeader } from "@/components/shared/section-header";
import { MEDIA_GRID, TrackListSkeleton } from "@/components/shared/skeletons";
import { TrackRows } from "@/components/shared/track-rows";
import { Button } from "@/components/ui/button";
import { type Artist, useArtist } from "@/hooks/useArtists";
import { useCollection } from "@/hooks/useCollection";
import { usePlayAlbum } from "@/hooks/usePlayAlbum";
import { albumMeta } from "@/lib/album-label";

export default function ArtistPage() {
  const params = useParams();
  const artistId = params.id as string;

  const queryClient = useQueryClient();
  const { data: artist, isLoading, error } = useArtist(artistId);
  const playAlbum = usePlayAlbum();
  const tracks = artist?.tracks ?? [];
  const context = {
    type: "standalone",
    name: `${artist?.name ?? "Artist"} - Top Tracks`,
  } as const;
  const { playing, play, shuffle } = useCollection(tracks, context);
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
      <ArtHeroSkeleton />
    );
  }

  const albums = (artist.albums ?? []).slice(0, 6);
  const featured = artist.featuredInTracks ?? [];
  const hasMoreAlbums = artist._count.albums > albums.length;

  return (
    <ArtPage
      artwork={artist.imageUrl}
      menu={{ kind: "artist", id: artist.id }}
      className="space-y-8 lg:space-y-12"
    >
      <ArtHero
        title={artist.name}
        artwork={artist.imageUrl}
        meta={[
          artist.verified && "Verified artist",
          `${artist._count.followers.toLocaleString()} ${artist._count.followers === 1 ? "follower" : "followers"}`,
          `${artist._count.tracks} ${artist._count.tracks === 1 ? "track" : "tracks"}`,
        ]}
        isPlaying={playing}
        canPlay={tracks.length > 0}
        onPlay={play}
        onShuffle={shuffle}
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

      {tracks.length > 0 && (
        <section className="space-y-3">
          <SectionHeader
            title="Popular"
            href={
              artist._count.tracks > 5
                ? `/artists/${artist.id}/tracks`
                : undefined
            }
            actionLabel={`Show all ${artist._count.tracks}`}
          />
          <TrackRows tracks={tracks} context={context} limit={5} numbered />
        </section>
      )}

      {albums.length > 0 && (
        <section className="space-y-4">
          <SectionHeader
            title="Albums"
            href={hasMoreAlbums ? `/artists/${artist.id}/albums` : undefined}
            actionLabel={`Show all ${artist._count.albums}`}
          />
          <div className={MEDIA_GRID}>
            {albums.map((album) => (
              <MediaCard
                key={album.id}
                href={`/albums/${album.id}`}
                title={album.title}
                subtitle={albumMeta(album)}
                imageUrl={album.coverImageUrl}
                onPlay={() => playAlbum(album.id)}
              />
            ))}
          </div>
        </section>
      )}

      {featured.length > 0 && (
        <section className="space-y-3">
          <SectionHeader title="Appears on" />
          <TrackRows
            tracks={featured}
            context={{
              type: "standalone",
              name: `${artist.name} - Appears On`,
            }}
            limit={5}
          />
        </section>
      )}

      {artist.collaborations && artist.collaborations.length > 0 && (
        <section className="space-y-4">
          <SectionHeader title="Collaborations" />
          <div className={MEDIA_GRID}>
            {artist.collaborations.map((collab) => (
              <MediaCard
                key={collab.id}
                href={`/collabs/${collab.id}`}
                title={collab.name}
                subtitle={collab.bio || "Collaboration"}
                imageUrl={collab.imageUrl}
                rounded
              />
            ))}
          </div>
        </section>
      )}

      {artist.bio && (
        <section className="space-y-2">
          <SectionHeader title={`About ${artist.name}`} />
          <MoreText>{artist.bio}</MoreText>
        </section>
      )}
    </ArtPage>
  );
}
