"use client";

import { Music } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { GenreTile } from "@/components/shared/genre-tile";
import { Button } from "@/components/ui/button";
import { useGenres } from "@/hooks/useGenres";

const GRID =
  "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 lg:gap-4 2xl:grid-cols-5";

export default function GenresPage() {
  const { data: genres, isLoading, isError, refetch } = useGenres();
  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-black tracking-tight sm:text-4xl lg:text-5xl">
        Categories
      </h1>
      {isLoading ? (
        <div className={GRID} aria-hidden="true">
          <div className="col-span-2 aspect-[2/1] animate-pulse rounded-[1.375rem] bg-muted sm:row-span-2 sm:aspect-auto" />
          {Array.from({ length: 10 }, (_, i) => (
            <div
              // biome-ignore lint/suspicious/noArrayIndexKey: placeholders
              key={i}
              className="aspect-[4/3] animate-pulse rounded-[1.375rem] bg-muted"
            />
          ))}
        </div>
      ) : isError ? (
        <EmptyState
          icon={<Music />}
          title="Categories didn't load"
          description="Check your connection and try again."
          action={<Button onClick={() => refetch()}>Try again</Button>}
        />
      ) : !genres?.length ? (
        <EmptyState
          icon={<Music />}
          title="No categories yet"
          description="They appear once songs in the library have a genre."
        />
      ) : (
        <div className={GRID}>
          {genres.map((genre, i) => (
            <GenreTile
              key={genre.name}
              genre={genre}
              large={i === 0}
              className={i === 0 ? "col-span-2 sm:row-span-2" : undefined}
            />
          ))}
        </div>
      )}
    </div>
  );
}
