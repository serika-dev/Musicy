"use client";

import { Download, Pause, Play, Shuffle, Trash2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { TrackListSkeleton } from "@/components/shared/skeletons";
import { TrackRows } from "@/components/shared/track-rows";
import { Button } from "@/components/ui/button";
import { useCollection } from "@/hooks/useCollection";
import {
  getNativeDownloads,
  type NativeDownloadedTrack,
  nativeDownloadToTrack,
  removeNativeDownload,
} from "@/lib/native-downloads";
import {
  getAllOfflineTracks,
  type OfflineTrackSummary,
  removeOfflineTrack,
} from "@/lib/offline-storage";
import type { Track } from "@/types/track";

interface DownloadRow {
  id: string;
  track: Track;
  downloadedAt: number;
  sizeBytes: number;
  hasWebCopy: boolean;
  hasNativeCopy: boolean;
}

const CONTEXT = {
  type: "standalone",
  id: "downloads",
  name: "Downloads",
} as const;

function formatBytes(bytes: number) {
  if (!bytes) return "0 MB";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let unit = 0;

  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }

  return `${value.toFixed(unit === 0 ? 0 : 1)} ${units[unit]}`;
}

function mergeDownloads(
  webTracks: OfflineTrackSummary[],
  nativeTracks: NativeDownloadedTrack[],
): DownloadRow[] {
  const rows = new Map<string, DownloadRow>();

  for (const item of nativeTracks) {
    rows.set(item.id, {
      id: item.id,
      track: nativeDownloadToTrack(item),
      downloadedAt: item.downloadedAt,
      sizeBytes: item.sizeBytes,
      hasWebCopy: false,
      hasNativeCopy: true,
    });
  }

  for (const item of webTracks) {
    const existing = rows.get(item.id);
    rows.set(item.id, {
      id: item.id,
      track: item.metadata,
      downloadedAt: Math.max(item.downloadedAt, existing?.downloadedAt ?? 0),
      sizeBytes: item.sizeBytes || existing?.sizeBytes || 0,
      hasWebCopy: true,
      hasNativeCopy: Boolean(item.nativeFileUri || existing?.hasNativeCopy),
    });
  }

  return Array.from(rows.values()).sort(
    (a, b) => b.downloadedAt - a.downloadedAt,
  );
}

export default function DownloadsPage() {
  const [rows, setRows] = useState<DownloadRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const tracks = useMemo(() => rows.map((row) => row.track), [rows]);
  const size = rows.reduce((sum, row) => sum + row.sizeBytes, 0);

  const refreshDownloads = useCallback(async () => {
    try {
      const [webTracks, nativeTracks] = await Promise.all([
        getAllOfflineTracks(),
        getNativeDownloads(),
      ]);
      setRows(mergeDownloads(webTracks, nativeTracks));
    } catch (error) {
      console.error("Failed to load downloads:", error);
      toast.error("Failed to load downloads");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshDownloads();

    const handleChange = () => refreshDownloads();
    window.addEventListener("musicy-downloads-changed", handleChange);
    window.addEventListener("online", handleChange);

    return () => {
      window.removeEventListener("musicy-downloads-changed", handleChange);
      window.removeEventListener("online", handleChange);
    };
  }, [refreshDownloads]);

  const { playing, play, shuffle } = useCollection(tracks, CONTEXT);

  const handleRemove = async (row: DownloadRow) => {
    try {
      await Promise.all([
        removeOfflineTrack(row.id),
        removeNativeDownload(row.id),
      ]);
      setRows((current) => current.filter((item) => item.id !== row.id));
      toast.info(`Removed "${row.track.title}" from downloads`);
    } catch (error) {
      console.error("Failed to remove download:", error);
      toast.error("Failed to remove download");
    }
  };

  return (
    <div className="space-y-6 pb-6 lg:space-y-8">
      <PageHeader
        title="Downloads"
        description={
          rows.length > 0
            ? `${rows.length} ${rows.length === 1 ? "song" : "songs"} · ${formatBytes(size)} · Ready without a connection`
            : "Songs you save play without a connection."
        }
        actions={
          rows.length > 0 && (
            <>
              <Button
                onClick={play}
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
                aria-label="Shuffle play"
                title="Shuffle play"
                className="size-12 rounded-full"
              >
                <Shuffle className="!size-5" />
              </Button>
            </>
          )
        }
      />

      {isLoading ? (
        <TrackListSkeleton count={8} />
      ) : rows.length > 0 ? (
        <TrackRows
          tracks={tracks}
          context={CONTEXT}
          trailing={(_, i) => {
            const row = rows[i];
            return (
              <>
                <span className="hidden min-w-20 text-right text-xs tabular-nums text-muted-foreground sm:block">
                  {formatBytes(row.sizeBytes)}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${row.track.title} from downloads`}
                  title="Remove download"
                  className="size-11 rounded-full text-muted-foreground hover:bg-red-500/15 hover:text-red-300"
                  onClick={() => handleRemove(row)}
                >
                  <Trash2 className="!size-[1.125rem]" />
                </Button>
              </>
            );
          }}
        />
      ) : (
        <EmptyState
          icon={<Download />}
          title="No downloads yet"
          description="Choose Download in any song's menu and it's kept here."
          action={
            <Button asChild className="rounded-full">
              <Link href="/search">Find songs</Link>
            </Button>
          }
        />
      )}
    </div>
  );
}
