"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Clock,
  Link2,
  Loader2,
  Plus,
  Search,
  Sparkles,
  UserRound,
  X,
  XCircle,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface Application {
  id: string;
  artistName: string;
  bio: string | null;
  links: string[];
  message: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  artist: { id: string; name: string; imageUrl: string | null } | null;
}

interface MyArtists {
  applications: Application[];
  artists: {
    id: string;
    name: string;
    imageUrl: string | null;
    verified: boolean;
  }[];
}

interface CatalogueArtist {
  id: string;
  name: string;
  imageUrl: string | null;
  _count?: { tracks?: number };
}

const fmtDate = (d: string) =>
  new Date(d).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

/** The "Apply" block of /join-artist: status for applicants, the form for everyone else. */
export function ArtistApplication() {
  const { status } = useSession();
  const { data, isLoading, refetch } = useQuery<MyArtists>({
    queryKey: ["artist-applications"],
    queryFn: async () => {
      const res = await fetch("/api/artist-applications");
      if (!res.ok) throw new Error("Couldn't load your application");
      return res.json();
    },
    enabled: status === "authenticated",
  });
  const [applyAgain, setApplyAgain] = useState(false);

  if (status === "loading" || (status === "authenticated" && isLoading))
    return (
      <Shell>
        <div className="flex justify-center py-10">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      </Shell>
    );

  if (status !== "authenticated")
    return (
      <Shell>
        <div className="space-y-4 text-center">
          <p className="text-xl font-bold tracking-tight">Log in to apply</p>
          <p className="mx-auto max-w-md text-sm text-muted-foreground">
            Your artist profile is run from your Musicy account, so you&apos;ll
            need one first. It&apos;s free.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button asChild className="rounded-full">
              <Link href="/register">Create an account</Link>
            </Button>
            <Button asChild variant="secondary" className="rounded-full">
              <Link href="/login">Log in</Link>
            </Button>
          </div>
        </div>
      </Shell>
    );

  const latest = data?.applications[0];
  const artists = data?.artists ?? [];
  const pending = latest?.status === "PENDING";

  return (
    <Shell>
      <div className="space-y-6">
        {artists.length > 0 && (
          <div className="space-y-3 rounded-2xl bg-emerald-400/10 p-4">
            <p className="flex items-center gap-2 font-semibold text-emerald-300">
              <CheckCircle2 className="h-5 w-5" /> You&apos;re in
            </p>
            <ul className="space-y-2">
              {artists.map((a) => (
                <li key={a.id} className="flex items-center gap-3">
                  <Avatar url={a.imageUrl} />
                  <span className="flex min-w-0 flex-1 items-center gap-1 truncate font-medium">
                    {a.name}
                    {a.verified && (
                      <BadgeCheck className="h-4 w-4 shrink-0 text-primary" />
                    )}
                  </span>
                </li>
              ))}
            </ul>
            <Button asChild className="rounded-full">
              <Link href="/studio">
                Open Artist Studio <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        )}

        {latest && latest.status !== "APPROVED" && (
          <StatusCard application={latest} />
        )}

        {pending ? null : artists.length > 0 ||
          latest?.status === "REJECTED" ? (
          applyAgain ? (
            <ApplicationForm
              onDone={() => {
                setApplyAgain(false);
                refetch();
              }}
              onCancel={() => setApplyAgain(false)}
            />
          ) : (
            <Button
              variant="secondary"
              className="rounded-full"
              onClick={() => setApplyAgain(true)}
            >
              <Plus className="h-4 w-4" />
              {artists.length > 0 ? "Apply for another artist" : "Apply again"}
            </Button>
          )
        ) : (
          <ApplicationForm onDone={() => refetch()} />
        )}
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-3xl bg-foreground/[0.06] p-5 sm:p-8">
      {children}
    </div>
  );
}

function Avatar({ url, size = 36 }: { url: string | null; size?: number }) {
  return (
    <div
      className="relative shrink-0 overflow-hidden rounded-full bg-secondary"
      style={{ width: size, height: size }}
    >
      {url ? (
        <Image
          src={url}
          alt=""
          fill
          sizes={`${size}px`}
          className="object-cover"
        />
      ) : (
        <UserRound className="absolute inset-0 m-auto h-1/2 w-1/2 text-muted-foreground" />
      )}
    </div>
  );
}

function StatusCard({ application }: { application: Application }) {
  const pending = application.status === "PENDING";
  return (
    <div
      className={cn(
        "space-y-2 rounded-xl border p-4",
        pending
          ? "border-amber-300/20 bg-amber-300/10"
          : "border-rose-400/20 bg-rose-400/10",
      )}
    >
      <p
        className={cn(
          "flex items-center gap-2 font-semibold",
          pending ? "text-amber-200" : "text-rose-300",
        )}
      >
        {pending ? (
          <Clock className="h-5 w-5" />
        ) : (
          <XCircle className="h-5 w-5" />
        )}
        {pending ? "Application received" : "Application not approved"}
      </p>
      <p className="text-sm text-muted-foreground">
        {application.artist
          ? `Claiming ${application.artist.name}`
          : application.artistName}{" "}
        · sent {fmtDate(application.createdAt)}
      </p>
      {pending ? (
        <p className="text-sm text-muted-foreground">
          We&apos;ll review it and your Artist Studio will appear here once
          it&apos;s approved. You can close this page.
        </p>
      ) : (
        application.reviewNote && (
          <p className="rounded-lg bg-black/20 p-3 text-sm">
            <span className="font-medium">Note from the team: </span>
            {application.reviewNote}
          </p>
        )
      )}
    </div>
  );
}

function ApplicationForm({
  onDone,
  onCancel,
}: {
  onDone: () => void;
  onCancel?: () => void;
}) {
  const qc = useQueryClient();
  const [mode, setMode] = useState<"new" | "claim">("new");
  const [artistName, setArtistName] = useState("");
  const [claimed, setClaimed] = useState<CatalogueArtist | null>(null);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [links, setLinks] = useState<{ id: number; url: string }[]>([
    { id: 0, url: "" },
  ]);
  const [bio, setBio] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const { data: results, isFetching } = useQuery<{
    artists: CatalogueArtist[];
  }>({
    queryKey: ["artist-claim-search", debounced],
    queryFn: async () => {
      const res = await fetch(
        `/api/artists?search=${encodeURIComponent(debounced)}&limit=6`,
      );
      if (!res.ok) throw new Error("Search failed");
      return res.json();
    },
    enabled: mode === "claim" && debounced.length >= 2 && !claimed,
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = mode === "claim" ? claimed?.name : artistName.trim();
    if (!name) {
      toast.error(
        mode === "claim"
          ? "Pick your artist from the search"
          : "Enter your artist name",
      );
      return;
    }
    if (!links.some((l) => l.url.trim())) {
      toast.error("Add at least one link to your music or profile");
      return;
    }
    setSending(true);
    try {
      const res = await fetch("/api/artist-applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          artistName: name,
          artistId: mode === "claim" ? claimed?.id : undefined,
          links: links.map((l) => l.url).filter((u) => u.trim()),
          bio,
          message,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok)
        throw new Error(data.message || "Couldn't send your application");
      toast.success("Application sent");
      qc.invalidateQueries({ queryKey: ["artist-applications"] });
      onDone();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Couldn't send your application",
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-6">
      <div className="space-y-2">
        <p className="text-sm font-medium">Is your music already on Musicy?</p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {(
            [
              ["new", "No, I'm new here", Sparkles],
              ["claim", "Yes, claim my artist", BadgeCheck],
            ] as const
          ).map(([value, label, Icon]) => (
            <button
              key={value}
              type="button"
              aria-pressed={mode === value}
              onClick={() => setMode(value)}
              className={cn(
                "flex items-center gap-3 rounded-xl border p-3 text-left text-sm transition-colors",
                mode === value
                  ? "border-primary bg-primary/10 text-foreground"
                  : "border-border bg-background/40 text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon
                className={cn("h-5 w-5", mode === value && "text-primary")}
              />
              {label}
            </button>
          ))}
        </div>
      </div>

      {mode === "new" ? (
        <div className="space-y-1.5">
          <label htmlFor="app-name" className="text-sm font-medium">
            Artist name
          </label>
          <Input
            id="app-name"
            value={artistName}
            onChange={(e) => setArtistName(e.target.value.slice(0, 100))}
            placeholder="The name listeners know you by"
            className="h-12 rounded-xl border-0 bg-foreground/[0.08] text-base"
            required
          />
        </div>
      ) : claimed ? (
        <div className="flex items-center gap-3 rounded-xl border border-primary/40 bg-primary/10 p-3">
          <Avatar url={claimed.imageUrl} size={44} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{claimed.name}</p>
            <p className="text-xs text-muted-foreground">
              We&apos;ll check this is you before handing it over.
            </p>
          </div>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Pick another artist"
            onClick={() => setClaimed(null)}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      ) : (
        <div className="space-y-2">
          <label htmlFor="app-search" className="text-sm font-medium">
            Find your artist
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="app-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search the catalogue"
              className="h-12 rounded-xl border-0 bg-foreground/[0.08] pl-9 text-base"
            />
            {isFetching && (
              <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
            )}
          </div>
          {debounced.length >= 2 && results && (
            <ul className="divide-y divide-border/50 overflow-hidden rounded-xl border border-border/60">
              {results.artists.length === 0 ? (
                <li className="p-3 text-sm text-muted-foreground">
                  No artist called &ldquo;{debounced}&rdquo;.{" "}
                  <button
                    type="button"
                    className="underline"
                    onClick={() => {
                      setMode("new");
                      setArtistName(debounced);
                    }}
                  >
                    Apply as a new artist
                  </button>
                </li>
              ) : (
                results.artists.map((a) => (
                  <li key={a.id}>
                    <button
                      type="button"
                      onClick={() => setClaimed(a)}
                      className="flex w-full items-center gap-3 p-2.5 text-left text-sm hover:bg-white/5"
                    >
                      <Avatar url={a.imageUrl} />
                      <span className="min-w-0 flex-1 truncate">{a.name}</span>
                      {a._count?.tracks != null && (
                        <span className="text-xs text-muted-foreground">
                          {a._count.tracks} songs
                        </span>
                      )}
                    </button>
                  </li>
                ))
              )}
            </ul>
          )}
        </div>
      )}

      <div className="space-y-2">
        <p className="text-sm font-medium">Where can we hear you?</p>
        <p className="text-xs text-muted-foreground">
          Links to your music or official profiles (Bandcamp, SoundCloud,
          YouTube, Spotify, social media). At least one.
        </p>
        {links.map((link, i) => (
          <div key={link.id} className="flex gap-2">
            <div className="relative flex-1">
              <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={link.url}
                onChange={(e) =>
                  setLinks((ls) =>
                    ls.map((l) =>
                      l.id === link.id ? { ...l, url: e.target.value } : l,
                    ),
                  )
                }
                placeholder="https://"
                aria-label={`Link ${i + 1}`}
                className="h-12 rounded-xl border-0 bg-foreground/[0.08] pl-9 text-base"
                inputMode="url"
              />
            </div>
            {links.length > 1 && (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label="Remove link"
                onClick={() =>
                  setLinks((ls) => ls.filter((l) => l.id !== link.id))
                }
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
        ))}
        {links.length < 5 && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-11 rounded-full px-5"
            onClick={() =>
              setLinks((ls) => [
                ...ls,
                { id: Math.max(...ls.map((l) => l.id)) + 1, url: "" },
              ])
            }
          >
            <Plus className="h-4 w-4" /> Add another link
          </Button>
        )}
      </div>

      <div className="space-y-1.5">
        <label htmlFor="app-bio" className="text-sm font-medium">
          Short bio{" "}
          <span className="font-normal text-muted-foreground">(optional)</span>
        </label>
        <Textarea
          id="app-bio"
          value={bio}
          onChange={(e) => setBio(e.target.value.slice(0, 1500))}
          rows={4}
          placeholder="Who you are and what you make. It becomes your profile bio if you don't have one yet."
          className="rounded-xl border-0 bg-foreground/[0.08] text-base"
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="app-message" className="text-sm font-medium">
          Anything else?{" "}
          <span className="font-normal text-muted-foreground">(optional)</span>
        </label>
        <Textarea
          id="app-message"
          value={message}
          onChange={(e) => setMessage(e.target.value.slice(0, 1500))}
          rows={3}
          placeholder="Release plans, label, or how we can confirm the artist is you."
          className="rounded-xl border-0 bg-foreground/[0.08] text-base"
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="submit"
          className="h-12 rounded-full px-7 font-bold"
          disabled={sending}
        >
          {sending && <Loader2 className="h-4 w-4 animate-spin" />}
          Send application
        </Button>
        {onCancel && (
          <Button
            type="button"
            variant="ghost"
            className="rounded-full"
            onClick={onCancel}
          >
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
