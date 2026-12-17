"use client";

import {
  AlertTriangle,
  ExternalLink,
  Loader2,
  Mic,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

interface AdminPodcast {
  id: string;
  title: string;
  author: string | null;
  imageUrl: string | null;
  feedUrl: string;
  isPublic: boolean;
  lastFetchedAt: string | null;
  lastFetchError: string | null;
  _count: { episodes: number; subscriptions: number };
}

interface DirectoryResult {
  name: string;
  author: string | null;
  feedUrl: string;
  imageUrl: string | null;
  genre: string | null;
  episodeCount: number | null;
  podcastId: string | null;
}

async function send(url: string, init?: RequestInit) {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || "Request failed");
  return data;
}

export function PodcastManager() {
  const [podcasts, setPodcasts] = useState<AdminPodcast[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedUrl, setFeedUrl] = useState("");
  const [adding, setAdding] = useState<string | null>(null);
  const [term, setTerm] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<DirectoryResult[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setPodcasts((await send("/api/admin/podcasts")).podcasts);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not load podcasts");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const add = async (url: string) => {
    if (!url.trim()) return;
    setAdding(url);
    try {
      const data = await send("/api/admin/podcasts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ feedUrl: url.trim() }),
      });
      toast.success(
        data.created
          ? `Added ${data.podcast.title} (${data.added} episodes)`
          : `${data.podcast.title} was already here: ${data.added} new episodes`,
      );
      setFeedUrl("");
      setResults((r) =>
        r
          ? r.map((x) =>
              x.feedUrl === url ? { ...x, podcastId: data.podcast.id } : x,
            )
          : r,
      );
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not add podcast");
    } finally {
      setAdding(null);
    }
  };

  const search = async () => {
    if (!term.trim()) return;
    setSearching(true);
    try {
      setResults(
        (
          await send(
            `/api/admin/podcasts/directory?q=${encodeURIComponent(term.trim())}`,
          )
        ).results,
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Search failed");
    } finally {
      setSearching(false);
    }
  };

  const refresh = async (p: AdminPodcast) => {
    setBusy(p.id);
    try {
      const data = await send(`/api/admin/podcasts/${p.id}/refresh`, {
        method: "POST",
      });
      toast.success(`${p.title}: ${data.added} new, ${data.updated} updated`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Refresh failed");
    } finally {
      setBusy(null);
      load();
    }
  };

  const setPublic = async (p: AdminPodcast, isPublic: boolean) => {
    setPodcasts((list) =>
      list.map((x) => (x.id === p.id ? { ...x, isPublic } : x)),
    );
    try {
      await send(`/api/admin/podcasts/${p.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPublic }),
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not update");
      load();
    }
  };

  const remove = async (p: AdminPodcast) => {
    if (
      !window.confirm(
        `Delete “${p.title}”? Its ${p._count.episodes} episodes, ${p._count.subscriptions} follows and everyone's progress go with it.`,
      )
    )
      return;
    setBusy(p.id);
    try {
      await send(`/api/admin/podcasts/${p.id}`, { method: "DELETE" });
      toast.success(`Deleted ${p.title}`);
      setPodcasts((list) => list.filter((x) => x.id !== p.id));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not delete");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <Card className="bg-raised border-0 shadow-none">
        <CardHeader className="border-b border-border pb-4">
          <CardTitle className="text-xl font-semibold text-white flex items-center gap-2">
            <Plus className="w-5 h-5 text-primary" />
            Add a podcast
          </CardTitle>
          <CardDescription className="text-muted-foreground text-xs">
            Paste an RSS feed, or find one in the Apple Podcasts directory.
            Episodes stream from the publisher and new ones are picked up
            automatically when the show is viewed.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 pt-4">
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              add(feedUrl);
            }}
          >
            <Input
              value={feedUrl}
              onChange={(e) => setFeedUrl(e.target.value)}
              placeholder="https://example.com/feed.xml"
              aria-label="RSS feed URL"
              className="bg-background/60 h-9"
            />
            <Button
              type="submit"
              disabled={!!adding || !feedUrl.trim()}
              className="gap-2 shrink-0 h-9"
            >
              {adding === feedUrl && feedUrl ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              Add feed
            </Button>
          </form>

          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              search();
            }}
          >
            <Input
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="Search the directory, e.g. Planet Money"
              aria-label="Search the podcast directory"
              className="bg-background/60 h-9"
            />
            <Button
              type="submit"
              variant="secondary"
              disabled={searching || !term.trim()}
              className="gap-2 shrink-0 h-9"
            >
              {searching ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Search className="w-4 h-4" />
              )}
              Search
            </Button>
          </form>

          {results && (
            <ul className="divide-y divide-border rounded-lg border border-border bg-background/60">
              {results.length === 0 && (
                <li className="px-3 py-3 text-sm text-muted-foreground">
                  No shows found.
                </li>
              )}
              {results.map((r) => (
                <li
                  key={r.feedUrl}
                  className="flex items-center gap-3 px-3 py-2"
                >
                  {r.imageUrl ? (
                    // biome-ignore lint/performance/noImgElement: directory artwork is on Apple's CDN
                    <img
                      src={r.imageUrl}
                      alt=""
                      className="h-10 w-10 shrink-0 rounded object-cover"
                    />
                  ) : (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-secondary">
                      <Mic className="h-4 w-4 text-muted-foreground" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-white">{r.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {[
                        r.author,
                        r.genre,
                        r.episodeCount ? `${r.episodeCount} episodes` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  {r.podcastId ? (
                    <Button
                      asChild
                      variant="ghost"
                      size="sm"
                      className="shrink-0"
                    >
                      <Link href={`/podcasts/${r.podcastId}`}>Added</Link>
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      onClick={() => add(r.feedUrl)}
                      disabled={!!adding}
                      className="shrink-0 gap-1"
                    >
                      {adding === r.feedUrl ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Plus className="w-3.5 h-3.5" />
                      )}
                      Add
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card className="bg-raised border-0 shadow-none">
        <CardHeader className="border-b border-border pb-4">
          <CardTitle className="text-xl font-semibold text-white flex items-center gap-2">
            <Mic className="w-5 h-5 text-primary" />
            Podcasts
          </CardTitle>
          <CardDescription className="text-muted-foreground text-xs">
            Hidden shows don't appear for listeners. Feeds refresh every 6 hours
            when someone opens the show, or now with refresh.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-4">
          {loading ? (
            <p className="text-xs text-muted-foreground">Loading podcasts…</p>
          ) : podcasts.length === 0 ? (
            <p className="text-xs text-muted-foreground">No podcasts yet.</p>
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border bg-background/60">
              {podcasts.map((p) => (
                <li
                  key={p.id}
                  className="flex flex-wrap items-center gap-3 px-3 py-2.5 sm:flex-nowrap"
                >
                  {p.imageUrl ? (
                    // biome-ignore lint/performance/noImgElement: small admin thumbnail
                    <img
                      src={p.imageUrl}
                      alt=""
                      className="h-11 w-11 shrink-0 rounded object-cover"
                    />
                  ) : (
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded bg-secondary">
                      <Mic className="h-4 w-4 text-muted-foreground" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/podcasts/${p.id}`}
                      className="block truncate text-sm text-white hover:underline"
                    >
                      {p.title}
                    </Link>
                    <p className="truncate text-xs text-muted-foreground">
                      {p._count.episodes} episodes · {p._count.subscriptions}{" "}
                      following ·{" "}
                      {p.lastFetchedAt
                        ? `checked ${new Date(p.lastFetchedAt).toLocaleString()}`
                        : "never checked"}
                    </p>
                    {p.lastFetchError && (
                      <p className="flex items-center gap-1 truncate text-xs text-amber-300">
                        <AlertTriangle className="h-3 w-3 shrink-0" />{" "}
                        {p.lastFetchError}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <div className="mr-2 flex items-center gap-2 text-xs text-muted-foreground">
                      <Switch
                        checked={p.isPublic}
                        onCheckedChange={(v) => setPublic(p, v)}
                        aria-label="Visible to listeners"
                      />
                      {p.isPublic ? "Public" : "Hidden"}
                    </div>
                    <Button
                      asChild
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground"
                    >
                      <a
                        href={p.feedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Open feed"
                      >
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => refresh(p)}
                      disabled={busy === p.id}
                      aria-label="Refresh feed"
                      className="h-8 w-8 text-muted-foreground"
                    >
                      <RefreshCw
                        className={`h-4 w-4 ${busy === p.id ? "animate-spin" : ""}`}
                      />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => remove(p)}
                      disabled={busy === p.id}
                      aria-label="Delete podcast"
                      className="h-8 w-8 text-rose-300 hover:text-rose-200"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
