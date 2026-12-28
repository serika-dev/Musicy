"use client";

import { useMutation, useQueries, useQueryClient } from "@tanstack/react-query";
import { Check, Music, Share, UserPlus } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { ArtHero, ArtHeroSkeleton, ArtPage } from "@/components/art-page";
import { GlassButton } from "@/components/glass-button";
import { ShareMenu } from "@/components/share-menu";
import { ArtistCard } from "@/components/shared/artist-card";
import { EmptyState } from "@/components/shared/empty-state";
import { MediaCard } from "@/components/shared/media-card";
import { MoreText } from "@/components/shared/more-text";
import { SectionHeader } from "@/components/shared/section-header";
import { MEDIA_GRID, TrackListSkeleton } from "@/components/shared/skeletons";
import { TrackRows } from "@/components/shared/track-rows";
import { Button } from "@/components/ui/button";
import { useArtist } from "@/hooks/useArtists";
import { useCollection } from "@/hooks/useCollection";
import { usePlayAlbum } from "@/hooks/usePlayAlbum";
import { albumMeta } from "@/lib/album-label";

const followKey = (id: string) => ["artist-following", id];

/** Follows every member at once; "following" means all of them. */
function useFollowAll(memberIds: string[], signedIn: boolean) {
  const queryClient = useQueryClient();
  const states = useQueries({
    queries: memberIds.map((id) => ({
      queryKey: followKey(id),
      queryFn: async () => {
        const res = await fetch(`/api/artists/${id}/follow`);
        if (!res.ok) throw new Error("Could not read follow state");
        return ((await res.json()) as { isFollowing: boolean }).isFollowing;
      },
      enabled: signedIn,
    })),
  });
  const following =
    memberIds.length > 0 && states.every((s) => s.data === true);

  const toggle = useMutation({
    mutationFn: async () => {
      // Only those that need changing: the server refuses a second follow.
      const ids = memberIds.filter((_, i) =>
        following ? states[i].data : !states[i].data,
      );
      const results = await Promise.all(
        ids.map((id) =>
          fetch(`/api/artists/${id}/follow`, {
            method: following ? "DELETE" : "POST",
          }),
        ),
      );
      if (results.some((r) => !r.ok)) throw new Error("Could not follow all");
    },
    onError: () => toast.error("Couldn't update who you follow"),
    onSettled: () =>
      Promise.all([
        ...memberIds.flatMap((id) => [
          queryClient.invalidateQueries({ queryKey: followKey(id) }),
          queryClient.invalidateQueries({ queryKey: ["artist", id] }),
        ]),
        queryClient.invalidateQueries({ queryKey: ["followed-artists"] }),
      ]),
  });
  return {
    following,
    toggle,
    ready: !signedIn || states.every((s) => !s.isLoading),
  };
}

export default function CollabPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data: session } = useSession();
  const { data: collab, isLoading, error } = useArtist(id);
  const members = collab?.collaborationArtists ?? [];
  const { following, toggle, ready } = useFollowAll(
    members.map((m) => m.id),
    !!session,
  );
  const tracks = collab?.tracks ?? [];
  const context = {
    type: "standalone",
    name: `${collab?.name ?? "Collaboration"} - Popular`,
  } as const;
  const { playing, play, shuffle } = useCollection(tracks, context);
  const playAlbum = usePlayAlbum();

  if (isLoading) {
    return (
      <div className="space-y-8">
        <ArtHeroSkeleton />
        <TrackListSkeleton count={8} />
      </div>
    );
  }

  if (error || !collab) {
    return (
      <EmptyState
        icon={<Music />}
        title="Collaboration not found"
        description="This collaboration doesn't exist or is not available."
        action={<Button onClick={() => router.back()}>Go back</Button>}
      />
    );
  }

  const albums = (collab.albums ?? []).slice(0, 6);
  const { followers, tracks: trackCount, albums: albumCount } = collab._count;

  return (
    <ArtPage
      artwork={collab.imageUrl}
      menu={{ kind: "artist", id: collab.id }}
      className="space-y-8 lg:space-y-12"
    >
      <ArtHero
        heading
        title={collab.name}
        artwork={collab.imageUrl}
        tags={["Collaboration"]}
        meta={[
          collab.verified && "Verified",
          `${followers.toLocaleString()} ${followers === 1 ? "follower" : "followers"}`,
          `${trackCount} ${trackCount === 1 ? "song" : "songs"}`,
        ]}
        isPlaying={playing}
        canPlay={tracks.length > 0}
        onPlay={play}
        onShuffle={shuffle}
        actions={
          <>
            {members.length > 0 && (
              <GlassButton
                filled={following}
                className="lg:w-auto lg:gap-2 lg:px-5"
                aria-pressed={following}
                aria-label={
                  following ? "Unfollow all artists" : "Follow all artists"
                }
                disabled={toggle.isPending || !ready}
                onClick={() =>
                  session
                    ? toggle.mutate()
                    : toast.error("Sign in to Musicy to follow artists")
                }
              >
                {following ? <Check strokeWidth={2.6} /> : <UserPlus />}
                <span className="hidden text-sm font-semibold lg:inline">
                  {following ? "Following all" : "Follow all"}
                </span>
              </GlassButton>
            )}
            <ShareMenu
              title={collab.name}
              url={`/collabs/${collab.id}`}
              id={collab.id}
              type="artist"
              trigger={
                <GlassButton aria-label="Share">
                  <Share />
                </GlassButton>
              }
            />
          </>
        }
      />

      {tracks.length > 0 && (
        <section className="space-y-3">
          <SectionHeader
            title="Popular"
            href={trackCount > 5 ? `/artists/${collab.id}/tracks` : undefined}
            actionLabel={`Show all ${trackCount}`}
          />
          <TrackRows tracks={tracks} context={context} limit={5} numbered />
        </section>
      )}

      {members.length > 0 && (
        <section className="space-y-4">
          <SectionHeader title="Artists" />
          <div className={MEDIA_GRID}>
            {members.map((m) => (
              <ArtistCard
                key={m.id}
                id={m.id}
                name={m.name}
                imageUrl={m.imageUrl}
                subtitle={m.verified ? "Verified artist" : "Artist"}
              />
            ))}
          </div>
        </section>
      )}

      {albums.length > 0 && (
        <section className="space-y-4">
          <SectionHeader
            title="Albums"
            href={
              albumCount > albums.length
                ? `/artists/${collab.id}/albums`
                : undefined
            }
            actionLabel={`Show all ${albumCount}`}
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

      {collab.bio && (
        <section className="space-y-2">
          <SectionHeader title={`About ${collab.name}`} />
          <MoreText>{collab.bio}</MoreText>
        </section>
      )}
    </ArtPage>
  );
}
