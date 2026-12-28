"use client";

import { Disc3 } from "lucide-react";
import { CataloguePage } from "@/components/shared/catalogue-page";
import { MediaCard } from "@/components/shared/media-card";
import { MEDIA_GRID, MediaGridSkeleton } from "@/components/shared/skeletons";
import { useCatalogue } from "@/hooks/useCatalogue";
import { usePlayAlbum } from "@/hooks/usePlayAlbum";
import { albumLabel } from "@/lib/album-label";
import type { ArtistCredit } from "@/lib/artist-credits";

interface Album {
  id: string;
  title: string;
  coverImageUrl?: string;
  albumType: string;
  credits?: ArtistCredit[];
  artist: { id: string; name: string };
}

export default function AlbumsPage() {
  const catalogue = useCatalogue<"albums", Album>({
    url: "/api/albums",
    field: "albums",
  });
  const playAlbum = usePlayAlbum();

  return (
    <CataloguePage
      title="Albums"
      noun="album"
      icon={<Disc3 />}
      catalogue={catalogue}
      skeleton={<MediaGridSkeleton count={18} />}
    >
      <div className={MEDIA_GRID}>
        {catalogue.items.map((album) => (
          <MediaCard
            key={album.id}
            href={`/albums/${album.id}`}
            title={album.title}
            subtitle={album.artist.name}
            artists={album}
            imageUrl={album.coverImageUrl}
            badge={albumLabel(album.albumType)}
            onPlay={() => playAlbum(album.id)}
          />
        ))}
      </div>
    </CataloguePage>
  );
}
