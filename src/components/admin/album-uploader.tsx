"use client";

import {
  CheckCircle2,
  Disc3,
  FolderUp,
  ImageIcon,
  Loader2,
  MinusCircle,
  RotateCcw,
  X,
  XCircle,
} from "lucide-react";
import { useCallback, useMemo, useRef, useState } from "react";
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
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

const AUDIO_EXT = /\.(flac|mp3|wav|m4a|alac|aac|ogg|opus)$/i;
const IMAGE_EXT = /\.(jpe?g|png|webp)$/i;
const COVER_NAME = /(^|[^a-z])(cover|folder|front|artwork)([^a-z]|$)/i;
const MAX_BYTES = 140 * 1024 * 1024;
const CONCURRENCY = 2;

type Status = "queued" | "uploading" | "created" | "duplicate" | "failed";

interface Item {
  id: string;
  file: File;
  path: string;
  status: Status;
  message?: string;
}

const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

function relPath(file: File): string {
  return (
    (file as File & { webkitRelativePath?: string }).webkitRelativePath ||
    file.name
  );
}

/** Recursively read a dropped folder (Chrome/Firefox/Safari all expose this). */
async function readEntry(
  entry: FileSystemEntry,
  prefix = "",
): Promise<{ file: File; path: string }[]> {
  if (entry.isFile) {
    const file = await new Promise<File>((res, rej) =>
      (entry as FileSystemFileEntry).file(res, rej),
    );
    return [{ file, path: prefix + file.name }];
  }
  if (entry.isDirectory) {
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    const all: FileSystemEntry[] = [];
    // readEntries returns batches of ~100 until it returns an empty array.
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((res, rej) =>
        reader.readEntries(res, rej),
      );
      if (batch.length === 0) break;
      all.push(...batch);
    }
    const nested = await Promise.all(
      all.map((e) => readEntry(e, `${prefix}${entry.name}/`)),
    );
    return nested.flat();
  }
  return [];
}

function pickCover(images: { file: File; path: string }[]): File | null {
  if (images.length === 0) return null;
  const ranked = [...images].sort((a, b) => {
    const score = (p: string) =>
      (COVER_NAME.test(p.replace(/^.*\//, "")) ? 2 : 0) -
      p.split("/").length * 0.1;
    return score(b.path) - score(a.path) || b.file.size - a.file.size;
  });
  return ranked[0].file;
}

interface AlbumUploaderProps {
  onUploaded?: () => void;
  /** Where each track is POSTed (default: the admin upload route). */
  endpoint?: string;
  /** Artist Studio: every track belongs to this artist; the field is fixed. */
  lockedArtistName?: string;
  title?: string;
  description?: string;
}

export function AlbumUploader({
  onUploaded,
  endpoint = "/api/admin/upload/album",
  lockedArtistName,
  title = "Album Uploader",
  description = "Drop a whole album folder. Tags, track numbers and embedded art are read from each file; artists are matched to existing ones automatically and tracks already in the library are skipped.",
}: AlbumUploaderProps) {
  const [items, setItems] = useState<Item[]>([]);
  const [cover, setCover] = useState<File | null>(null);
  const [albumTitle, setAlbumTitle] = useState("");
  const [albumArtist, setAlbumArtist] = useState("");
  const [year, setYear] = useState("");
  const [genre, setGenre] = useState("");
  const [albumType, setAlbumType] = useState("ALBUM");
  const [isPublic, setIsPublic] = useState(true);
  const [running, setRunning] = useState(false);
  const [dragging, setDragging] = useState(false);
  const folderInput = useRef<HTMLInputElement>(null);
  const filesInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);

  const coverPreview = useMemo(
    () => (cover ? URL.createObjectURL(cover) : null),
    [cover],
  );

  const addFiles = useCallback((entries: { file: File; path: string }[]) => {
    const audio = entries.filter((e) => AUDIO_EXT.test(e.file.name));
    const images = entries.filter((e) => IMAGE_EXT.test(e.file.name));
    if (audio.length === 0) {
      toast.error("No audio files found (FLAC, MP3, WAV, M4A, OGG, Opus)");
      return;
    }
    const detected = pickCover(images);
    if (detected) setCover((c) => c ?? detected);
    setItems((prev) => {
      const seen = new Set(prev.map((p) => p.path));
      const next = audio
        .filter((a) => !seen.has(a.path))
        .map((a) => ({
          id: `${a.path}:${a.file.size}`,
          file: a.file,
          path: a.path,
          status:
            a.file.size > MAX_BYTES
              ? ("failed" as Status)
              : ("queued" as Status),
          message:
            a.file.size > MAX_BYTES
              ? "Over 140MB — use the MCP server"
              : undefined,
        }));
      return [...prev, ...next].sort((x, y) =>
        collator.compare(x.path, y.path),
      );
    });
  }, []);

  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (running) return;
    const entries = Array.from(e.dataTransfer.items)
      .map((i) => i.webkitGetAsEntry?.())
      .filter((x): x is FileSystemEntry => !!x);
    if (entries.length > 0) {
      addFiles((await Promise.all(entries.map((en) => readEntry(en)))).flat());
    } else {
      addFiles(
        Array.from(e.dataTransfer.files).map((f) => ({
          file: f,
          path: f.name,
        })),
      );
    }
  };

  const update = (id: string, patch: Partial<Item>) =>
    setItems((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));

  const start = async () => {
    const queue = items
      .filter((i) => i.status === "queued" || i.status === "failed")
      .filter((i) => i.file.size <= MAX_BYTES);
    if (queue.length === 0) return;
    setRunning(true);
    let coverApplied = false;
    let created = 0;
    let duplicates = 0;
    let failed = 0;

    const send = async (item: Item) => {
      update(item.id, { status: "uploading", message: undefined });
      const fd = new FormData();
      fd.append("audioFile", item.file, item.file.name);
      if (albumTitle.trim()) fd.append("albumTitle", albumTitle.trim());
      if (!lockedArtistName && albumArtist.trim())
        fd.append("albumArtistName", albumArtist.trim());
      if (year.trim()) fd.append("year", year.trim());
      if (genre.trim()) fd.append("genre", genre.trim());
      fd.append("albumType", albumType);
      fd.append("isPublic", String(isPublic));
      if (cover && !coverApplied) fd.append("coverImage", cover, cover.name);
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          body: fd,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
        if (data.status === "duplicate") {
          duplicates++;
          update(item.id, {
            status: "duplicate",
            message: `Already in library (${data.artist?.name})`,
          });
        } else {
          created++;
          coverApplied = true;
          update(item.id, {
            status: "created",
            message: [data.artist?.name, data.album?.title]
              .filter(Boolean)
              .join(" — "),
          });
        }
      } catch (err) {
        failed++;
        update(item.id, {
          status: "failed",
          message: err instanceof Error ? err.message : "Upload failed",
        });
      }
    };

    // The first track goes alone so the album and its artist exist before
    // the rest run in parallel.
    await send(queue[0]);
    let next = 1;
    await Promise.all(
      Array.from(
        { length: Math.min(CONCURRENCY, queue.length - 1) },
        async () => {
          while (next < queue.length) await send(queue[next++]);
        },
      ),
    );

    setRunning(false);
    onUploaded?.();
    if (failed > 0)
      toast.error(
        `${created} uploaded, ${duplicates} already existed, ${failed} failed`,
      );
    else
      toast.success(
        `${created} uploaded${duplicates ? `, ${duplicates} already existed` : ""}`,
      );
  };

  const counts: Partial<Record<Status, number>> = {};
  for (const i of items) counts[i.status] = (counts[i.status] ?? 0) + 1;
  const done = (counts.created ?? 0) + (counts.duplicate ?? 0);
  const pending = items.filter(
    (i) =>
      (i.status === "queued" || i.status === "failed") &&
      i.file.size <= MAX_BYTES,
  ).length;

  return (
    <Card className="bg-raised border-0 shadow-none">
      <CardHeader className="border-b border-border pb-4">
        <CardTitle className="text-xl font-semibold text-white flex items-center gap-2">
          <Disc3 className="w-5 h-5 text-primary" />
          {title}
        </CardTitle>
        <CardDescription className="text-muted-foreground text-xs">
          {description}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5 pt-4">
        <section
          aria-label="Drop album files"
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={cn(
            "flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors",
            dragging
              ? "border-primary bg-primary/10"
              : "border-border bg-background/60",
          )}
        >
          <FolderUp className="w-8 h-8 text-muted-foreground" />
          <p className="text-sm text-white font-medium">
            Drop an album folder or audio files here
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={running}
              onClick={() => folderInput.current?.click()}
            >
              Choose folder
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={running}
              onClick={() => filesInput.current?.click()}
            >
              Choose files
            </Button>
          </div>
          <input
            ref={folderInput}
            type="file"
            className="hidden"
            // @ts-expect-error non-standard but supported by every current browser
            webkitdirectory=""
            multiple
            onChange={(e) => {
              addFiles(
                Array.from(e.target.files ?? []).map((f) => ({
                  file: f,
                  path: relPath(f),
                })),
              );
              e.target.value = "";
            }}
          />
          <input
            ref={filesInput}
            type="file"
            className="hidden"
            multiple
            accept=".flac,.mp3,.wav,.m4a,.alac,.aac,.ogg,.opus,image/*"
            onChange={(e) => {
              addFiles(
                Array.from(e.target.files ?? []).map((f) => ({
                  file: f,
                  path: f.name,
                })),
              );
              e.target.value = "";
            }}
          />
        </section>

        <div className="grid grid-cols-1 md:grid-cols-[120px_1fr] gap-5">
          <div className="relative w-[7.5rem] group">
            <button
              type="button"
              onClick={() => coverInput.current?.click()}
              disabled={running}
              className="aspect-square w-[7.5rem] overflow-hidden rounded-lg border border-border bg-background/60 flex items-center justify-center"
              title="Album cover (optional — embedded art is used otherwise)"
            >
              {coverPreview ? (
                // biome-ignore lint/performance/noImgElement: local object URL preview
                <img
                  src={coverPreview}
                  alt="Album cover"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center gap-1 text-muted-foreground">
                  <ImageIcon className="w-6 h-6" />
                  <span className="text-[0.625rem]">Cover</span>
                </div>
              )}
            </button>
            {cover && !running && (
              <button
                type="button"
                aria-label="Remove cover"
                onClick={() => setCover(null)}
                className="absolute top-1 right-1 rounded-full bg-black/70 p-0.5 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
              >
                <X className="w-3 h-3 text-white" />
              </button>
            )}
          </div>
          <input
            ref={coverInput}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              setCover(e.target.files?.[0] ?? null);
              e.target.value = "";
            }}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-white text-xs font-bold">
                Album title
              </Label>
              <Input
                value={albumTitle}
                onChange={(e) => setAlbumTitle(e.target.value)}
                placeholder="From tags"
                disabled={running}
                className="bg-background/60 h-9"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-white text-xs font-bold">
                Album artist
              </Label>
              <Input
                value={lockedArtistName ?? albumArtist}
                onChange={(e) => setAlbumArtist(e.target.value)}
                placeholder="From tags"
                disabled={running || !!lockedArtistName}
                readOnly={!!lockedArtistName}
                className="bg-background/60 h-9"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-white text-xs font-bold">Year</Label>
              <Input
                value={year}
                onChange={(e) =>
                  setYear(e.target.value.replace(/\D/g, "").slice(0, 4))
                }
                placeholder="From tags"
                inputMode="numeric"
                disabled={running}
                className="bg-background/60 h-9"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-white text-xs font-bold">Genre</Label>
              <Input
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                placeholder="From tags"
                disabled={running}
                className="bg-background/60 h-9"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-white text-xs font-bold">Type</Label>
              <select
                value={albumType}
                onChange={(e) => setAlbumType(e.target.value)}
                disabled={running}
                className="w-full h-9 rounded-md bg-background/60 border border-border px-3 text-sm text-white"
              >
                <option value="ALBUM">Album</option>
                <option value="EP">EP</option>
                <option value="SINGLE">Single</option>
                <option value="COMPILATION">Compilation</option>
                <option value="MIXTAPE">Mixtape</option>
              </select>
            </div>
            <div className="flex items-center gap-2 pt-5">
              <Switch
                checked={isPublic}
                onCheckedChange={setIsPublic}
                disabled={running}
                id="album-public"
              />
              <Label
                htmlFor="album-public"
                className="text-white text-xs font-bold"
              >
                Public
              </Label>
            </div>
          </div>
        </div>

        {items.length > 0 && (
          <div className="rounded-lg border border-border bg-background/60">
            <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2 text-xs text-muted-foreground">
              <span>
                {items.length} track{items.length === 1 ? "" : "s"}
                {done > 0 && ` · ${done} done`}
                {counts.failed ? ` · ${counts.failed} failed` : ""}
              </span>
              {!running && (
                <button
                  type="button"
                  className="hover:text-white"
                  onClick={() => setItems([])}
                >
                  Clear
                </button>
              )}
            </div>
            <ul className="max-h-80 overflow-y-auto divide-y divide-border">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center gap-3 px-3 py-2 text-sm"
                >
                  {item.status === "uploading" ? (
                    <Loader2 className="w-4 h-4 shrink-0 animate-spin text-primary" />
                  ) : item.status === "created" ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                  ) : item.status === "duplicate" ? (
                    <MinusCircle className="w-4 h-4 shrink-0 text-amber-400" />
                  ) : item.status === "failed" ? (
                    <XCircle className="w-4 h-4 shrink-0 text-rose-400" />
                  ) : (
                    <span className="w-4 h-4 shrink-0 rounded-full border border-muted-foreground/50" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-white">
                      {item.path.replace(/^.*\//, "")}
                    </p>
                    {item.message && (
                      <p
                        className={cn(
                          "truncate text-xs",
                          item.status === "failed"
                            ? "text-rose-300"
                            : "text-muted-foreground",
                        )}
                      >
                        {item.message}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    {(item.file.size / 1024 / 1024).toFixed(1)} MB
                  </span>
                  {!running && item.status !== "uploading" && (
                    <button
                      type="button"
                      aria-label="Remove"
                      onClick={() =>
                        setItems((prev) => prev.filter((p) => p.id !== item.id))
                      }
                      className="text-muted-foreground hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        <Button
          type="button"
          onClick={start}
          disabled={running || pending === 0}
          className="w-full bg-primary hover:bg-primary/90 text-white font-bold h-11 text-base gap-2"
        >
          {running ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" /> Uploading {done + 1}{" "}
              of {items.length}…
            </>
          ) : counts.failed && pending > 0 && done > 0 ? (
            <>
              <RotateCcw className="w-4 h-4" /> Retry {pending} failed
            </>
          ) : (
            `Upload ${pending || ""} track${pending === 1 ? "" : "s"}`
          )}
        </Button>
      </CardContent>
    </Card>
  );
}
