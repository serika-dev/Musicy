"use client";

import { Music, Pause, Play, Shuffle } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { Suspense, useEffect } from "react";
import { CataloguePage } from "@/components/shared/catalogue-page";
import { TrackListSkeleton } from "@/components/shared/skeletons";
import { TrackRows } from "@/components/shared/track-rows";
import { Button } from "@/components/ui/button";
import { useCatalogue } from "@/hooks/useCatalogue";
import { useCollection } from "@/hooks/useCollection";
import { genreHref } from "@/hooks/useGenres";
import type { Track } from "@/types/track";

const CONTEXT = { type: "standalone", id: "tracks", name: "Songs" } as const;

function Songs() {
  const { status } = useSession();
  const router = useRouter();
  const genre = useSearchParams().get("genre");
  const catalogue = useCatalogue<"tracks", Track>({
    url: "/api/tracks",
    field: "tracks",
    enabled: status === "authenticated" && !genre,
  });
  const { playing, play, shuffle } = useCollection(catalogue.items, CONTEXT);

  useEffect(() => {
    if (status === "unauthenticated") router.push("/login");
    // Categories have pages of their own now; old links still work.
    else if (genre) router.replace(genreHref(genre));
  }, [status, genre, router]);

  return (
    <CataloguePage
      title="Songs"
      noun="song"
      icon={<Music />}
      catalogue={catalogue}
      action={
        <>
          <Button
            onClick={play}
            disabled={catalogue.items.length === 0}
            className="h-12 gap-2 rounded-full px-6 text-[0.9375rem] font-bold"
          >
            {playing ? (
              <Pause className="!size-5 fill-current" />
            ) : (
              <Play className="!size-5 fill-current" />
            )}
            {playing ? "Pause" : "Play"}
          </Button>
          <Button
            variant="secondary"
            size="icon"
            onClick={shuffle}
            disabled={catalogue.items.length === 0}
            aria-label="Shuffle play"
            title="Shuffle play"
            className="size-12 rounded-full"
          >
            <Shuffle className="!size-5" />
          </Button>
        </>
      }
      skeleton={<TrackListSkeleton count={12} />}
    >
      <TrackRows tracks={catalogue.items} context={CONTEXT} />
    </CataloguePage>
  );
}

export default function TracksPage() {
  return (
    <Suspense fallback={<TrackListSkeleton count={12} />}>
      <Songs />
    </Suspense>
  );
}
