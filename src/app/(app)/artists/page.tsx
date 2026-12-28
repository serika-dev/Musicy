"use client";

import { Mic2 } from "lucide-react";
import { ArtistCard } from "@/components/shared/artist-card";
import { CataloguePage } from "@/components/shared/catalogue-page";
import { MEDIA_GRID, MediaGridSkeleton } from "@/components/shared/skeletons";
import { useCatalogue } from "@/hooks/useCatalogue";

interface Artist {
  id: string;
  name: string;
  imageUrl?: string;
  verified: boolean;
  _count: { tracks: number };
}

export default function ArtistsPage() {
  const catalogue = useCatalogue<"artists", Artist>({
    url: "/api/artists",
    field: "artists",
  });

  return (
    <CataloguePage
      title="Artists"
      noun="artist"
      icon={<Mic2 />}
      catalogue={catalogue}
      skeleton={<MediaGridSkeleton count={18} rounded />}
    >
      <div className={MEDIA_GRID}>
        {catalogue.items.map((artist) => (
          <ArtistCard
            key={artist.id}
            id={artist.id}
            name={artist.name}
            imageUrl={artist.imageUrl}
            subtitle={`${artist.verified ? "Verified · " : ""}${artist._count.tracks} ${artist._count.tracks === 1 ? "song" : "songs"}`}
          />
        ))}
      </div>
    </CataloguePage>
  );
}
