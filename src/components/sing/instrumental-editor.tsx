"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Link2,
  Loader2,
  MicOff,
  Music,
  RotateCcw,
  Search,
  Upload,
  X,
} from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { cn, formatDuration } from "@/lib/utils";

export interface TrackBrief {
  id: string;
  title: string;
  duration: number;
  artistDisplay: string | null;
  artist: { id: string; name: string };
  album: { id: string; title: string; coverImageUrl: string | null } | null;
}

interface Detail extends TrackBrief {
  vocalType: "unknown" | "vocal" | "instrumental";
  vocalTypeSource: string | null;
  singDisabled: boolean;
  instrumental: {
    source: "linked" | "uploaded" | "separated";
    status: "pending" | "processing" | "ready" | "failed";
    manual: boolean;
    offsetMs: number;
    format: string | null;
    duration: number | null;
    error: string | null;
    linkedTrack: TrackBrief | null;
  } | null;
  suggestions: { id: string; score: number; instrumental: TrackBrief }[];
  instrumentalOf: TrackBrief[];
  aligned?: boolean;
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || "Something went wrong");
  return data as T;
}

const TYPES = [
  ["auto", "Automatic"],
  ["vocal", "Has vocals"],
  ["instrumental", "Instrumental"],
] as const;

/** Choose what one track plays in Sing mode. */
export function InstrumentalEditor({
  trackId,
  onClose,
}: {
  trackId: string | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={!!trackId} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] w-[calc(100vw-1.5rem)] max-w-lg overflow-y-auto border-border bg-card">
        {trackId && <Editor key={trackId} trackId={trackId} />}
      </DialogContent>
    </Dialog>
  );
}

function Editor({ trackId }: { trackId: string }) {
  const url = `/api/studio/tracks/${trackId}/instrumental`;
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [picking, setPicking] = useState(false);

  const { data, error } = useQuery<Detail>({
    queryKey: ["instrumental", trackId],
    queryFn: () => call(url),
    staleTime: 0,
    // An uploaded file is still being prepared for streaming.
    refetchInterval: (q) => {
      const s = q.state.data?.instrumental?.status;
      return s === "processing" ? 3000 : s === "pending" ? 15_000 : false;
    },
  });

  const change = useMutation({
    mutationFn: (init: RequestInit) => call<Detail>(url, init),
    onSuccess: (d) => {
      qc.setQueryData(["instrumental", trackId], d);
      qc.invalidateQueries({ queryKey: ["sing-tracks"] });
      if (d.aligned === false)
        toast.warning(
          "Saved, but the two recordings don't line up. Check the timing before you rely on it.",
          { duration: 8000 },
        );
      else toast.success("Saved");
    },
    onError: (e) => toast.error(e.message),
  });
  const patch = (body: object) =>
    change.mutate({
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  const busy = change.isPending;

  const upload = (file: File | undefined) => {
    if (!file) return;
    const form = new FormData();
    form.set("audioFile", file);
    change.mutate({ method: "POST", body: form });
  };

  const header = (
    <DialogHeader>
      <DialogTitle className="pr-6">{data?.title ?? "Sing mode"}</DialogTitle>
      <DialogDescription>
        {data
          ? `${data.artistDisplay ?? data.artist.name} · ${formatDuration(data.duration)}`
          : "What this song plays with the vocals off."}
      </DialogDescription>
    </DialogHeader>
  );
  if (error)
    return (
      <>
        {header}
        <p className="py-6 text-sm text-muted-foreground">{error.message}</p>
      </>
    );
  if (!data)
    return (
      <>
        {header}
        <Loader2 className="mx-auto my-10 h-6 w-6 animate-spin text-muted-foreground" />
      </>
    );

  const inst = data.instrumental;
  const isInstrumental = data.vocalType === "instrumental";
  const chosenType =
    data.vocalTypeSource === "manual" ? data.vocalType : "auto";

  return (
    <>
      {header}
      <div className="min-w-0 space-y-6 py-2">
        <fieldset disabled={busy} className="space-y-2">
          <legend className="mb-2 text-sm font-medium">This track</legend>
          <div className="flex flex-wrap gap-2">
            {TYPES.map(([value, label]) => (
              <button
                key={value}
                type="button"
                className="chip"
                data-active={chosenType === value}
                aria-pressed={chosenType === value}
                onClick={() =>
                  chosenType !== value && patch({ vocalType: value })
                }
              >
                {label}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            {isInstrumental
              ? `${data.vocalTypeSource === "title" ? "The title says this is an instrumental. " : data.vocalTypeSource === "audio" ? "We listened and found no singing. " : ""}No Sing button, and it's never sent for vocal removal.`
              : "Instrumentals are recognised by their title."}
          </p>
        </fieldset>

        {isInstrumental ? (
          <section className="space-y-2">
            <h3 className="text-sm font-medium">Used by</h3>
            {data.instrumentalOf.length ? (
              <ul className="space-y-1">
                {data.instrumentalOf.map((t) => (
                  <li key={t.id}>
                    <TrackLine track={t} link />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">
                No song uses this instrumental yet. Open the song and link it
                there.
              </p>
            )}
          </section>
        ) : (
          <>
            <section className="space-y-3">
              <h3 className="text-sm font-medium">Instrumental</h3>
              {inst ? (
                <div className="space-y-3 rounded-lg bg-secondary/40 p-3">
                  {inst.linkedTrack ? (
                    <TrackLine track={inst.linkedTrack} link />
                  ) : (
                    <p className="text-sm">
                      {inst.source === "uploaded"
                        ? "Uploaded file"
                        : inst.status === "ready"
                          ? "Vocals removed by Musicy"
                          : "Vocal removal"}
                      {inst.duration
                        ? ` · ${inst.format ?? ""} ${formatDuration(inst.duration)}`
                        : ""}
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    {inst.status === "failed"
                      ? `Failed: ${inst.error ?? "unknown error"}`
                      : inst.status !== "ready"
                        ? inst.source !== "separated"
                          ? "Being prepared for streaming…"
                          : inst.status === "pending"
                            ? "Waiting for its turn"
                            : "Removing the vocals…"
                        : inst.manual
                          ? "Chosen by hand"
                          : inst.source === "linked"
                            ? "Matched by title and audio"
                            : "Automatic"}
                  </p>
                  {/* Our own are cut from the song itself, so never shifted. */}
                  {inst.source !== "separated" && (
                    <OffsetField
                      key={inst.offsetMs}
                      value={inst.offsetMs}
                      disabled={busy}
                      onSave={(offsetMs) => patch({ offsetMs })}
                    />
                  )}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  None yet. Link the official instrumental or upload one; either
                  sounds better than automatic vocal removal.
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  aria-expanded={picking}
                  onClick={() => setPicking((v) => !v)}
                >
                  <Link2 className="h-4 w-4" />
                  Link a track
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => fileRef.current?.click()}
                >
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                  Upload a file
                </Button>
                {(!inst ||
                  (inst.source === "separated" &&
                    inst.status === "failed")) && (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy || data.singDisabled}
                    onClick={() => patch({ removeVocals: true })}
                  >
                    <MicOff className="h-4 w-4" />
                    {inst ? "Try again" : "Remove the vocals"}
                  </Button>
                )}
                {inst?.manual && (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => change.mutate({ method: "DELETE" })}
                  >
                    <RotateCcw className="h-4 w-4" />
                    Back to automatic
                  </Button>
                )}
                <input
                  ref={fileRef}
                  type="file"
                  accept=".flac,.wav,.mp3,.m4a,.aac,.ogg,.opus,.alac"
                  aria-label="Instrumental file"
                  className="hidden"
                  onChange={(e) => {
                    upload(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </div>
              {picking && (
                <Picker
                  url={`${url}/candidates`}
                  disabled={busy}
                  onPick={(id) => {
                    setPicking(false);
                    patch({ linkedTrackId: id });
                  }}
                />
              )}
            </section>

            {data.suggestions.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-sm font-medium">
                  Is this the instrumental?
                </h3>
                <p className="text-xs text-muted-foreground">
                  The titles match, but the recordings don&rsquo;t clearly line
                  up. Open it and listen before you accept.
                </p>
                <ul className="space-y-1">
                  {data.suggestions.map((s) => (
                    <li key={s.id}>
                      <TrackLine track={s.instrumental} link>
                        <Button
                          size="icon"
                          variant="ghost"
                          disabled={busy}
                          aria-label={`Use ${s.instrumental.title}`}
                          onClick={() =>
                            patch({ suggestionId: s.id, accept: true })
                          }
                        >
                          <Check className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          disabled={busy}
                          aria-label={`Reject ${s.instrumental.title}`}
                          onClick={() =>
                            patch({ suggestionId: s.id, accept: false })
                          }
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </TrackLine>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <div className="flex items-center justify-between gap-4 border-t border-border pt-4">
              <div>
                <Label htmlFor="sing-enabled">Sing mode</Label>
                <p className="mt-1 text-xs text-muted-foreground">
                  Off hides the Sing button and stops vocal removal for this
                  song.
                </p>
              </div>
              <Switch
                id="sing-enabled"
                checked={!data.singDisabled}
                disabled={busy}
                onCheckedChange={(on) => patch({ singDisabled: !on })}
              />
            </div>
          </>
        )}
      </div>
    </>
  );
}

function TrackLine({
  track,
  link,
  children,
}: {
  track: TrackBrief;
  /** Title opens the track's page, where it can be played. */
  link?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded bg-secondary">
        {track.album?.coverImageUrl ? (
          // biome-ignore lint/performance/noImgElement: small remote thumbnail
          <img
            src={track.album.coverImageUrl}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover"
          />
        ) : (
          <Music className="h-4 w-4 text-muted-foreground" />
        )}
      </div>
      <div className="min-w-0 flex-1 text-left">
        <p className="truncate text-sm font-medium">
          {link ? (
            <Link
              href={`/tracks/${track.id}`}
              target="_blank"
              className="hover:underline"
            >
              {track.title}
            </Link>
          ) : (
            track.title
          )}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {track.artistDisplay ?? track.artist.name} ·{" "}
          {formatDuration(track.duration)}
        </p>
      </div>
      {children}
    </div>
  );
}

function OffsetField({
  value,
  disabled,
  onSave,
}: {
  value: number;
  disabled: boolean;
  onSave: (ms: number) => void;
}) {
  const [text, setText] = useState(String(value));
  const n = Number(text);
  const valid =
    text.trim() !== "" && Number.isInteger(n) && Math.abs(n) <= 60_000;
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid && n !== value) onSave(n);
      }}
    >
      <Label htmlFor="sing-offset" className="text-xs text-muted-foreground">
        Starts later by (ms)
      </Label>
      <Input
        id="sing-offset"
        value={text}
        disabled={disabled}
        aria-invalid={!valid}
        onChange={(e) => setText(e.target.value)}
        className="h-8 w-24 tabular-nums"
      />
      {valid && n !== value && (
        <Button type="submit" size="sm" variant="ghost" disabled={disabled}>
          Save
        </Button>
      )}
    </form>
  );
}

function Picker({
  url,
  disabled,
  onPick,
}: {
  url: string;
  disabled: boolean;
  onPick: (id: string) => void;
}) {
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);
  const { data, error, isFetching } = useQuery<{
    tracks: (TrackBrief & { vocalType: string })[];
  }>({
    queryKey: ["instrumental-candidates", url, term],
    queryFn: () => call(`${url}?q=${encodeURIComponent(term)}`),
    placeholderData: (prev) => prev,
  });
  return (
    <div className="space-y-2 rounded-lg border border-border p-2">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search tracks"
          aria-label="Search tracks"
          className="pl-9"
        />
      </div>
      <ul
        className={cn("max-h-64 overflow-y-auto", isFetching && "opacity-60")}
      >
        {data?.tracks.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onPick(t.id)}
              className="w-full rounded-md p-2 hover:bg-accent"
            >
              <TrackLine track={t}>
                {t.vocalType === "instrumental" && (
                  <span className="shrink-0 text-xs text-muted-foreground">
                    Instrumental
                  </span>
                )}
              </TrackLine>
            </button>
          </li>
        ))}
        {(error || (data && !data.tracks.length)) && (
          <li className="p-4 text-center text-sm text-muted-foreground">
            {error?.message ?? "No tracks found"}
          </li>
        )}
      </ul>
    </div>
  );
}
