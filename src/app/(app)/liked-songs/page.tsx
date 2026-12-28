"use client";

import { Heart } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useEffect } from "react";
import { ArtHero, ArtHeroSkeleton, ArtPage } from "@/components/art-page";
import { EmptyState } from "@/components/shared/empty-state";
import { TrackListSkeleton } from "@/components/shared/skeletons";
import { TrackRows } from "@/components/shared/track-rows";
import { Button } from "@/components/ui/button";
import { useAllPages } from "@/hooks/useAllPages";
import { useCollection } from "@/hooks/useCollection";
import { LIKED_PALETTE } from "@/lib/art-palette";
import type { Track } from "@/types/track";

const CONTEXT = { type: "standalone", name: "Liked Songs" } as const;

export default function LikedSongsPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const {
    items: tracks,
    total,
    isLoading,
    failed,
    retry,
  } = useAllPages<"tracks", Track>(
    ["liked-songs"],
    session ? "/api/user/liked-songs" : null,
    "tracks",
  );
  const { playing, play, shuffle } = useCollection(tracks, CONTEXT);

  useEffect(() => {
    if (status === "unauthenticated") router.push("/login");
  }, [status, router]);

  if (status === "unauthenticated") return null;

  return (
    <ArtPage
      artwork={null}
      palette={LIKED_PALETTE}
      menu={{ kind: "page" }}
      className="space-y-6"
    >
      {status === "loading" || isLoading ? (
        <>
          <ArtHeroSkeleton />
          <TrackListSkeleton count={8} />
        </>
      ) : (
        <>
          <ArtHero
            heading
            title="Liked Songs"
            artwork={null}
            emblem={<Heart className="fill-current" />}
            artist={{
              name: session?.user?.name || "You",
              imageUrl: session?.user?.image,
              href: "/profile",
            }}
            meta={[
              !failed &&
                `${total.toLocaleString()} ${total === 1 ? "song" : "songs"}`,
            ]}
            isPlaying={playing}
            canPlay={tracks.length > 0}
            onPlay={play}
            onShuffle={shuffle}
          />
          {failed ? (
            <EmptyState
              icon={<Heart />}
              title="Couldn't load your liked songs"
              description="Check your connection and try again."
              action={<Button onClick={retry}>Try again</Button>}
            />
          ) : tracks.length > 0 ? (
            <TrackRows tracks={tracks} context={CONTEXT} numbered />
          ) : (
            <EmptyState
              icon={<Heart />}
              title="No liked songs yet"
              description="Tap the heart on any song and it lands here."
              action={
                <Button asChild className="rounded-full">
                  <Link href="/search">Find songs</Link>
                </Button>
              }
            />
          )}
        </>
      )}
    </ArtPage>
  );
}
