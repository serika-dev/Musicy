"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Music,
  Search,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn, formatDuration } from "@/lib/utils";
import { InstrumentalEditor, type TrackBrief } from "./instrumental-editor";

interface Row extends TrackBrief {
  coverImageUrl: string | null;
  vocalType: string;
  singDisabled: boolean;
  instrumental: {
    source: "linked" | "uploaded" | "separated";
    status: string;
    manual: boolean;
    linkedTrack: { id: string; title: string } | null;
  } | null;
  _count: { instrumentalSuggestions: number };
}

const FILTERS = [
  ["all", "All"],
  ["review", "Needs review"],
  ["chosen", "Chosen by hand"],
  ["matched", "Matched"],
  ["separated", "Vocals removed"],
  ["queue", "In the queue"],
  ["none", "None yet"],
  ["instrumental", "Instrumentals"],
  ["off", "Sing off"],
] as const;

const PAGE = 25;

function status(t: Row): { text: string; attention?: boolean } {
  if (t.singDisabled) return { text: "Sing off" };
  if (t.vocalType === "instrumental") return { text: "Instrumental" };
  if (t._count.instrumentalSuggestions)
    return { text: "Needs review", attention: true };
  const i = t.instrumental;
  if (!i) return { text: "None yet" };
  if (i.status === "failed") return { text: "Failed", attention: true };
  if (i.status === "pending") return { text: "Waiting" };
  if (i.status !== "ready")
    return {
      text: i.source === "separated" ? "Removing vocals" : "Preparing",
    };
  if (i.linkedTrack) return { text: i.linkedTrack.title };
  return { text: i.source === "uploaded" ? "Uploaded file" : "Vocals removed" };
}

/** Tracks and their Sing status; `endpoint` decides whose. */
export function SingManager({ endpoint }: { endpoint: string }) {
  const [filter, setFilter] = useState<string>("all");
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setTerm(q.trim());
      setPage(0);
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  const { data, error, isFetching } = useQuery<{
    tracks: Row[];
    total: number;
    counts: Record<string, number>;
  }>({
    queryKey: ["sing-tracks", endpoint, filter, term, page],
    queryFn: async () => {
      const res = await fetch(
        `${endpoint}?${new URLSearchParams({ filter, q: term, offset: String(page * PAGE) })}`,
      );
      if (!res.ok) throw new Error("Couldn't load tracks");
      return res.json();
    },
    placeholderData: keepPreviousData,
  });
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE));

  return (
    <div className="space-y-4">
      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search tracks"
          aria-label="Search tracks"
          className="pl-9"
        />
      </div>
      <div className="flex flex-wrap gap-2">
        {FILTERS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            className="chip"
            data-active={filter === value}
            aria-pressed={filter === value}
            onClick={() => {
              setFilter(value);
              setPage(0);
            }}
          >
            {label}
            {data && (
              <span className="ml-1.5 tabular-nums opacity-60">
                {data.counts[value]?.toLocaleString("en")}
              </span>
            )}
          </button>
        ))}
      </div>

      {error ? (
        <p className="py-10 text-center text-sm text-muted-foreground">
          {error.message}
        </p>
      ) : !data ? (
        <Loader2 className="mx-auto my-10 h-6 w-6 animate-spin text-muted-foreground" />
      ) : !data.tracks.length ? (
        <p className="py-10 text-center text-sm text-muted-foreground">
          {filter === "review" ? "Nothing to review" : "No tracks here"}
        </p>
      ) : (
        <ul
          className={cn(
            "divide-y divide-border/50 rounded-xl bg-secondary/30",
            isFetching && "opacity-70",
          )}
        >
          {data.tracks.map((t) => {
            const art = t.coverImageUrl || t.album?.coverImageUrl;
            const s = status(t);
            return (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => setEditing(t.id)}
                  className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-accent/50"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded bg-secondary">
                    {art ? (
                      // biome-ignore lint/performance/noImgElement: small remote thumbnail
                      <img
                        src={art}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Music className="h-4 w-4 text-muted-foreground" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{t.title}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {t.artistDisplay ?? t.artist.name} ·{" "}
                      {formatDuration(t.duration)}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "max-w-[40%] truncate text-right text-xs",
                      s.attention ? "text-amber-400" : "text-muted-foreground",
                    )}
                  >
                    {s.text}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {pages > 1 && (
        <div className="flex items-center justify-end gap-2 text-sm text-muted-foreground">
          <span className="tabular-nums">
            {page + 1} of {pages}
          </span>
          <Button
            size="icon"
            variant="ghost"
            aria-label="Previous page"
            disabled={page === 0}
            onClick={() => setPage((p) => p - 1)}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            aria-label="Next page"
            disabled={page + 1 >= pages}
            onClick={() => setPage((p) => p + 1)}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}

      <InstrumentalEditor trackId={editing} onClose={() => setEditing(null)} />
    </div>
  );
}
