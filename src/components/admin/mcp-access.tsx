"use client";

import { Check, Copy, KeyRound, Loader2, Plug, Trash2 } from "lucide-react";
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

interface McpKey {
  id: string;
  name: string;
  preview: string;
  createdAt: string;
  lastUsed: string | null;
}

function CopyBlock({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="relative rounded-md border border-border bg-background/80">
      <pre className="overflow-x-auto px-3 py-2.5 pr-10 text-xs text-white/90 font-mono whitespace-pre-wrap break-all">
        {text}
      </pre>
      <button
        type="button"
        aria-label="Copy"
        onClick={async () => {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
        className="absolute top-2 right-2 text-muted-foreground hover:text-white"
      >
        {copied ? (
          <Check className="w-4 h-4 text-emerald-400" />
        ) : (
          <Copy className="w-4 h-4" />
        )}
      </button>
    </div>
  );
}

export function McpAccess() {
  const [keys, setKeys] = useState<McpKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);
  const [fresh, setFresh] = useState<string | null>(null);
  const [endpoint, setEndpoint] = useState("/api/mcp");
  useEffect(() => setEndpoint(`${window.location.origin}/api/mcp`), []);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/mcp-keys");
      if (res.ok) setKeys((await res.json()).keys);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const create = async () => {
    setCreating(true);
    try {
      const res = await fetch("/api/admin/mcp-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim() || "Claude Code" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed");
      setFresh(data.key);
      setName("");
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not create key");
    } finally {
      setCreating(false);
    }
  };

  const revoke = async (id: string) => {
    const res = await fetch(
      `/api/admin/mcp-keys?id=${encodeURIComponent(id)}`,
      { method: "DELETE" },
    );
    if (res.ok) {
      toast.success("Key revoked");
      setKeys((k) => k.filter((x) => x.id !== id));
    } else toast.error("Could not revoke key");
  };

  return (
    <Card className="bg-raised border-0 shadow-none">
      <CardHeader className="border-b border-border pb-4">
        <CardTitle className="text-xl font-semibold text-white flex items-center gap-2">
          <Plug className="w-5 h-5 text-primary" />
          MCP access
        </CardTitle>
        <CardDescription className="text-muted-foreground text-xs">
          Let Claude Code (or any MCP client) upload albums from your computer.
          Files go straight to storage, so there's no 140MB limit. Keys act as
          your admin account — keep them private.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5 pt-4">
        {fresh && (
          <div className="space-y-2 rounded-lg border border-primary/40 bg-primary/10 p-3">
            <p className="text-sm text-white font-medium">
              New key — copy it now, it won't be shown again.
            </p>
            <CopyBlock text={fresh} />
            <p className="text-xs text-muted-foreground">
              Add the server to Claude Code:
            </p>
            <CopyBlock
              text={`claude mcp add --transport http musicy ${endpoint} --header "Authorization: Bearer ${fresh}"`}
            />
          </div>
        )}

        <div className="flex gap-2">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Key name, e.g. Desktop"
            className="bg-background/60 h-9"
            onKeyDown={(e) => e.key === "Enter" && create()}
          />
          <Button
            type="button"
            onClick={create}
            disabled={creating}
            className="gap-2 shrink-0 h-9"
          >
            {creating ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <KeyRound className="w-4 h-4" />
            )}
            Create key
          </Button>
        </div>

        {loading ? (
          <p className="text-xs text-muted-foreground">Loading keys…</p>
        ) : keys.length === 0 ? (
          <p className="text-xs text-muted-foreground">No MCP keys yet.</p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border bg-background/60">
            {keys.map((k) => (
              <li
                key={k.id}
                className="flex items-center gap-3 px-3 py-2 text-sm"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-white">
                    {k.name.replace(/^MCP: /, "")}
                  </p>
                  <p className="truncate text-xs text-muted-foreground font-mono">
                    {k.preview} ·{" "}
                    {k.lastUsed
                      ? `used ${new Date(k.lastUsed).toLocaleDateString()}`
                      : "never used"}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => revoke(k.id)}
                  className="text-rose-300 hover:text-rose-200 gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Revoke
                </Button>
              </li>
            ))}
          </ul>
        )}

        <div className="space-y-1.5 text-xs text-muted-foreground">
          <p className="text-white font-medium">Then just ask, e.g.</p>
          <p className="italic">
            "Upload the album in ~/Music/YOASOBI/THE BOOK to Musicy"
          </p>
          <p className="italic">
            "Give every track without a genre one based on its album" ·
            "Fetch lyrics for this album" · "Merge the duplicate artists"
          </p>
          <p>
            34 tools: upload and import albums; list, inspect and edit tracks,
            albums, artists and genres (in bulk); ordered multi-artist
            credits and splitting combined artists; merge duplicates; fetch
            lyrics; replace audio; rebuild renditions; add and manage
            podcasts; delete. Endpoint:{" "}
            <span className="font-mono text-white/80">{endpoint}</span>
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
