"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ExternalLink, Loader2, Mic2, UserRound, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

type Status = "PENDING" | "APPROVED" | "REJECTED";

interface AdminApplication {
  id: string;
  artistName: string;
  bio: string | null;
  links: string[];
  message: string | null;
  status: Status;
  reviewNote: string | null;
  createdAt: string;
  reviewedAt: string | null;
  user: {
    id: string;
    username: string | null;
    displayName: string | null;
    email: string;
    avatarUrl: string | null;
    createdAt: string;
  };
  artist: {
    id: string;
    name: string;
    imageUrl: string | null;
    ownerId: string | null;
    _count: { tracks: number; albums: number };
  } | null;
  nameMatch: { id: string; name: string; ownerId: string | null } | null;
}

const fmt = (d: string) => new Date(d).toLocaleDateString();

/** Admin: review applications to run an artist in Artist Studio. */
export function ArtistApplications() {
  const [status, setStatus] = useState<Status>("PENDING");
  const qc = useQueryClient();
  const { data, isLoading } = useQuery<{
    applications: AdminApplication[];
    counts: Partial<Record<Status, number>>;
  }>({
    queryKey: ["admin-artist-applications", status],
    queryFn: async () => {
      const res = await fetch(
        `/api/admin/artist-applications?status=${status}`,
      );
      if (!res.ok) throw new Error("Couldn't load applications");
      return res.json();
    },
  });

  const review = useMutation({
    mutationFn: async (v: {
      id: string;
      action: "approve" | "reject";
      note?: string;
      artistId?: string;
    }) => {
      const res = await fetch(`/api/admin/artist-applications/${v.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(v),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.message || "Review failed");
      return body;
    },
    onSuccess: (_d, v) => {
      toast.success(
        v.action === "approve"
          ? "Approved: Artist Studio unlocked"
          : "Application rejected",
      );
      qc.invalidateQueries({ queryKey: ["admin-artist-applications"] });
    },
    onError: (e) =>
      toast.error(e instanceof Error ? e.message : "Review failed"),
  });

  const apps = data?.applications ?? [];

  return (
    <Card className="bg-raised border-0 shadow-none">
      <CardHeader className="border-b border-border pb-4">
        <CardTitle className="flex items-center gap-2 text-xl font-semibold text-white">
          <Mic2 className="h-5 w-5 text-primary" />
          Artist applications
        </CardTitle>
        <CardDescription className="text-xs text-muted-foreground">
          Approving gives the account its own artist in Artist Studio: the
          artist they claimed, an existing one you link, or a new one. They can
          then upload, publish and edit that artist&apos;s profile.
        </CardDescription>
        <div className="flex flex-wrap gap-2 pt-2">
          {(["PENDING", "APPROVED", "REJECTED"] as const).map((s) => (
            <button
              key={s}
              type="button"
              className="chip"
              data-active={status === s}
              aria-pressed={status === s}
              onClick={() => setStatus(s)}
            >
              {s[0] + s.slice(1).toLowerCase()}
              {data?.counts[s] ? ` · ${data.counts[s]}` : ""}
            </button>
          ))}
        </div>
      </CardHeader>
      <CardContent className="space-y-4 pt-4">
        {isLoading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : apps.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            No {status.toLowerCase()} applications.
          </p>
        ) : (
          apps.map((a) => (
            <ApplicationRow
              key={a.id}
              app={a}
              busy={review.isPending && review.variables?.id === a.id}
              onReview={(v) => review.mutate({ id: a.id, ...v })}
            />
          ))
        )}
      </CardContent>
    </Card>
  );
}

function ApplicationRow({
  app,
  busy,
  onReview,
}: {
  app: AdminApplication;
  busy: boolean;
  onReview: (v: {
    action: "approve" | "reject";
    note?: string;
    artistId?: string;
  }) => void;
}) {
  const [note, setNote] = useState("");
  const pending = app.status === "PENDING";
  const who = app.user.displayName || app.user.username || app.user.email;
  const match = app.nameMatch;
  const matchTaken = !!match?.ownerId && match.ownerId !== app.user.id;

  return (
    <div className="space-y-3 rounded-xl border border-border bg-background/50 p-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full bg-secondary">
          {app.user.avatarUrl ? (
            // biome-ignore lint/performance/noImgElement: avatars may be external
            <img
              src={app.user.avatarUrl}
              alt=""
              className="h-full w-full object-cover"
            />
          ) : (
            <UserRound className="m-2.5 h-5 w-5 text-muted-foreground" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-white">
            {app.artist ? (
              <>
                Claims{" "}
                <Link
                  href={`/artists/${app.artist.id}`}
                  className="text-primary hover:underline"
                >
                  {app.artist.name}
                </Link>
                <span className="ml-1 text-xs font-normal text-muted-foreground">
                  ({app.artist._count.albums} releases,{" "}
                  {app.artist._count.tracks} songs)
                </span>
              </>
            ) : (
              <>New artist: {app.artistName}</>
            )}
          </p>
          <p className="text-xs text-muted-foreground">
            {who} · {app.user.email} · account since {fmt(app.user.createdAt)} ·
            applied {fmt(app.createdAt)}
          </p>
        </div>
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
            app.status === "PENDING" && "bg-amber-300/15 text-amber-200",
            app.status === "APPROVED" && "bg-emerald-400/15 text-emerald-300",
            app.status === "REJECTED" && "bg-rose-400/15 text-rose-300",
          )}
        >
          {app.status}
        </span>
      </div>

      {app.links.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {app.links.map((l) => (
            <li key={l}>
              <a
                href={l}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="inline-flex max-w-[22rem] items-center gap-1 truncate rounded-full bg-secondary px-3 py-1 text-xs text-foreground hover:bg-secondary/70"
              >
                <ExternalLink className="h-3 w-3 shrink-0" />
                <span className="truncate">
                  {l.replace(/^https?:\/\//, "")}
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
      {app.bio && (
        <p className="whitespace-pre-line text-sm text-white/80">{app.bio}</p>
      )}
      {app.message && (
        <p className="whitespace-pre-line rounded-lg bg-secondary/50 p-3 text-sm text-white/80">
          {app.message}
        </p>
      )}
      {!pending && app.reviewNote && (
        <p className="text-xs text-muted-foreground">Note: {app.reviewNote}</p>
      )}

      {pending && (
        <div className="space-y-3 border-t border-border pt-3">
          {match && (
            <p
              className={cn(
                "text-xs",
                matchTaken ? "text-rose-300" : "text-amber-200",
              )}
            >
              &ldquo;{match.name}&rdquo; is already in the catalogue
              {matchTaken
                ? " and run by another account."
                : ". Approving will hand that artist over."}
            </p>
          )}
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            placeholder="Note to the applicant (shown to them if you reject)"
            className="bg-background/60 text-sm"
          />
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={busy || matchTaken}
              onClick={() =>
                onReview({
                  action: "approve",
                  note,
                  artistId:
                    !app.artist && match && !matchTaken ? match.id : undefined,
                })
              }
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              {app.artist
                ? `Approve claim`
                : match
                  ? `Approve and link ${match.name}`
                  : "Approve and create artist"}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => onReview({ action: "reject", note })}
              className="text-rose-300 hover:text-rose-200"
            >
              <X className="h-4 w-4" />
              Reject
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
