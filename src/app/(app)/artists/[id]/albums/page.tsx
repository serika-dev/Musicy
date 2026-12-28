"use client";

import { Disc3 } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArtHero, ArtHeroSkeleton, ArtPage } from "@/components/art-page";
import { EmptyState } from "@/components/shared/empty-state";
import { MediaCard } from "@/components/shared/media-card";
import { MEDIA_GRID, MediaGridSkeleton } from "@/components/shared/skeletons";
import { Button } from "@/components/ui/button";
import { useAllPages } from "@/hooks/useAllPages";
import { type Album, useArtist } from "@/hooks/useArtists";
import { usePlayAlbum } from "@/hooks/usePlayAlbum";
import { albumMeta } from "@/lib/album-label";

export default function ArtistAlbumsPage() {
  const { id } = useParams<{ id: string }>();
  const { data: artist } = useArtist(id);
  const {
    items: albums,
    total,
    isLoading,
    failed,
    retry,
  } = useAllPages<"albums", Album>(
    ["artist-albums", id],
    `/api/artists/${id}/albums`,
    "albums",
  );
  const playAlbum = usePlayAlbum();

  if (isLoading || (!artist && !failed && albums.length > 0)) {
    return (
      <div className="space-y-6">
        <ArtHeroSkeleton />
        <MediaGridSkeleton count={12} />
      </div>
    );
  }

  if (failed || albums.length === 0) {
    return (
      <EmptyState
        icon={<Disc3 />}
        title={failed ? "Couldn't load these albums" : "No albums yet"}
        description={
          failed
            ? "Check your connection and try again."
            : "This artist has no public albums yet."
        }
        action={
          failed ? (
            <Button onClick={retry}>Try again</Button>
          ) : (
            <Button asChild>
              <Link href={`/artists/${id}`}>Back to artist</Link>
            </Button>
          )
        }
      />
    );
  }

  return (
    <ArtPage
      artwork={artist?.imageUrl}
      menu={{ kind: "artist", id }}
      className="space-y-8"
    >
      <ArtHero
        heading
        title="All albums"
        artwork={artist?.imageUrl}
        artist={{
          name: artist?.name ?? "Artist",
          imageUrl: artist?.imageUrl,
          verified: artist?.verified,
          href: `/artists/${id}`,
        }}
        meta={[`${total.toLocaleString()} ${total === 1 ? "album" : "albums"}`]}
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
    </ArtPage>
  );
}
