"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

interface Status {
  enabled: boolean;
  workers: string[];
  waiting: number;
  running: { id: string; title: string }[];
  ready: number;
  failed: number;
  backlog: { popular: number; all: number };
  queued?: number;
  removed?: number;
}

const URL = "/api/admin/instrumentals/queue";
const n = (x: number) => x.toLocaleString("en");
const songs = (x: number) => `${n(x)} ${x === 1 ? "song" : "songs"}`;

async function call(init?: RequestInit): Promise<Status> {
  const res = await fetch(URL, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || "Something went wrong");
  return data;
}

/** How vocal removal is doing, and ways to give it more songs. Admins only. */
export function SeparationPanel() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["separation"],
    queryFn: () => call(),
    refetchInterval: 15_000,
  });
  const change = useMutation({
    mutationFn: call,
    onSuccess: (d) => {
      qc.setQueryData(["separation"], d);
      qc.invalidateQueries({ queryKey: ["sing-tracks"] });
      toast.success(
        d.queued !== undefined
          ? `${songs(d.queued)} added to the queue`
          : `${songs(d.removed ?? 0)} taken out of the queue`,
      );
    },
    onError: (e) => toast.error(e.message),
  });
  if (!data) return null;

  const add = (scope: "popular" | "all") =>
    change.mutate({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scope }),
    });
  const { popular, all } = data.backlog;
  const now = data.running.map((t) => t.title).join(", ");

  return (
    <section
      aria-label="Vocal removal"
      className="space-y-3 rounded-xl bg-secondary/30 p-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-sm font-medium">Vocal removal</h3>
        <p className="text-xs text-muted-foreground">
          {!data.enabled
            ? "Not set up yet"
            : data.workers.length
              ? `Running on ${data.workers.join(", ")}`
              : "No worker is online"}
        </p>
      </div>
      <p className="text-sm text-muted-foreground">
        {now ? `Working on ${now}. ` : ""}
        {songs(data.waiting)} waiting, {n(data.ready)} done
        {data.failed ? `, ${n(data.failed)} failed` : ""}.
        {data.waiting && !data.workers.length
          ? " They start when a worker comes online."
          : ""}
      </p>
      {data.enabled && (
        <div className="flex flex-wrap gap-2">
          {popular > 0 && (
            <Button
              size="sm"
              variant="secondary"
              disabled={change.isPending}
              onClick={() => add("popular")}
            >
              {change.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Queue {n(popular)} popular
            </Button>
          )}
          {all > popular && (
            <Button
              size="sm"
              variant="secondary"
              disabled={change.isPending}
              onClick={() => add("all")}
            >
              Queue all {n(all)}
            </Button>
          )}
          {data.waiting > 0 && (
            <Button
              size="sm"
              variant="ghost"
              disabled={change.isPending}
              onClick={() => change.mutate({ method: "DELETE" })}
            >
              Empty the queue
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
