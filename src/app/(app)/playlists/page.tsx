"use client";

import { ListMusic, Plus } from "lucide-react";
import { useSession } from "next-auth/react";
import { useState } from "react";
import { CataloguePage } from "@/components/shared/catalogue-page";
import { Chips } from "@/components/shared/chips";
import { MediaCard } from "@/components/shared/media-card";
import { MEDIA_GRID, MediaGridSkeleton } from "@/components/shared/skeletons";
import { Button } from "@/components/ui/button";
import { useCatalogue } from "@/hooks/useCatalogue";
import { type Playlist, useNewPlaylist } from "@/hooks/usePlaylist";
import { usePlayPlaylist } from "@/hooks/usePlayPlaylist";

export default function PlaylistsPage() {
  const { data: session } = useSession();
  const [whose, setWhose] = useState<"all" | "mine">("all");
  const mine = whose === "mine";
  const catalogue = useCatalogue<"playlists", Playlist>({
    url: "/api/playlists",
    field: "playlists",
    params: mine ? "userOnly=true" : "",
  });
  const play = usePlayPlaylist();
  const { create, isCreating } = useNewPlaylist();

  const createButton = session && (
    <Button
      onClick={create}
      disabled={isCreating}
      className="h-12 gap-2 rounded-full px-6 text-[0.9375rem] font-bold"
    >
      <Plus className="!size-5" />
      Create playlist
    </Button>
  );

  return (
    <CataloguePage
      title="Playlists"
      noun="playlist"
      icon={<ListMusic />}
      catalogue={catalogue}
      action={createButton}
      filters={
        session && (
          <Chips
            label="Whose playlists"
            value={whose}
            onChange={setWhose}
            options={[
              { value: "all", label: "Everyone's" },
              { value: "mine", label: "Yours" },
            ]}
          />
        )
      }
      empty={
        mine
          ? {
              title: "You haven't made a playlist yet",
              description: "Start one, then add songs from any song's menu.",
              action: createButton,
            }
          : undefined
      }
      skeleton={<MediaGridSkeleton count={18} />}
    >
      <div className={MEDIA_GRID}>
        {catalogue.items.map((p) => (
          <MediaCard
            key={p.id}
            href={`/playlists/${p.id}`}
            title={p.name}
            subtitle={`${p._count.tracks} ${p._count.tracks === 1 ? "song" : "songs"} · ${p.owner.displayName || p.owner.username || "Unknown"}`}
            imageUrl={p.coverImageUrl}
            onPlay={p._count.tracks > 0 ? () => play(p.id, p.name) : undefined}
            fallback={
              <div className="flex h-full w-full items-center justify-center bg-foreground/[0.09]">
                <ListMusic className="size-10 text-foreground/50" />
              </div>
            }
          />
        ))}
      </div>
    </CataloguePage>
  );
}
