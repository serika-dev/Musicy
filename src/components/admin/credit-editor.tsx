"use client";

import { ArrowDown, ArrowUp, GripVertical, Plus, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CREDIT_ROLES, creditDisplay, withJoinPhrases } from "@/lib/artist-credits";
import { cn } from "@/lib/utils";

export interface CreditRow {
  artistId: string;
  role: string;
  /** null = automatic (", ", " & ", " feat. "). */
  joinPhrase: string | null;
}

interface CreditEditorProps {
  value: CreditRow[];
  onChange: (rows: CreditRow[]) => void;
  artists: { id: string; name: string }[];
  disabled?: boolean;
}

/** Credits as the API wants them: automatic join phrases are left out. */
export function creditRowsToPayload(rows: CreditRow[]) {
  return rows
    .filter((r) => r.artistId)
    .map((r) => ({
      artistId: r.artistId,
      role: r.role,
      ...(r.joinPhrase == null ? {} : { joinPhrase: r.joinPhrase }),
    }));
}

/**
 * Ordered artist credits: drag (or use the arrows) to reorder, pick a role,
 * and optionally type the text that follows each artist.
 */
export function CreditEditor({ value, onChange, artists, disabled }: CreditEditorProps) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const names = new Map(artists.map((a) => [a.id, a.name]));

  const move = (from: number, to: number) => {
    if (to < 0 || to >= value.length || from === to) return;
    const next = [...value];
    const [row] = next.splice(from, 1);
    next.splice(to, 0, row);
    onChange(next);
  };
  const update = (i: number, patch: Partial<CreditRow>) =>
    onChange(value.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  const preview = creditDisplay(
    withJoinPhrases(
      value
        .filter((r) => r.artistId)
        .map((r) => ({ name: names.get(r.artistId) ?? "?", role: r.role, joinPhrase: r.joinPhrase })),
    ),
  );

  return (
    <div className="space-y-2">
      <ol className="space-y-1.5">
        {value.map((row, i) => (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: rows have no id until saved; order is the identity
            key={i}
            draggable={!disabled}
            onDragStart={(e) => {
              e.dataTransfer.effectAllowed = "move";
              setDragIndex(i);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setOverIndex(i);
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (dragIndex !== null) move(dragIndex, i);
              setDragIndex(null);
              setOverIndex(null);
            }}
            onDragEnd={() => {
              setDragIndex(null);
              setOverIndex(null);
            }}
            className={cn(
              "flex flex-wrap items-center gap-1.5 rounded-md border border-border bg-background/40 p-1.5",
              overIndex === i && dragIndex !== null && dragIndex !== i && "border-primary",
            )}
          >
            <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-muted-foreground" aria-hidden />
            <span className="w-4 text-center text-[0.6875rem] tabular-nums text-muted-foreground">{i + 1}</span>
            <select
              aria-label={`Artist ${i + 1}`}
              value={row.artistId}
              disabled={disabled}
              onChange={(e) => update(i, { artistId: e.target.value })}
              className="h-8 min-w-0 flex-1 basis-36 rounded-md border border-border bg-background/60 px-2 text-xs font-semibold text-white"
            >
              <option value="">Select artist...</option>
              {artists.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <select
              aria-label={`Role of artist ${i + 1}`}
              value={row.role}
              disabled={disabled}
              onChange={(e) => update(i, { role: e.target.value })}
              className="h-8 rounded-md border border-border bg-background/60 px-2 text-xs text-white"
            >
              {CREDIT_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <Input
              aria-label={`Text after artist ${i + 1}`}
              value={row.joinPhrase ?? ""}
              placeholder={i === value.length - 1 ? "(end)" : "auto"}
              disabled={disabled || i === value.length - 1}
              onChange={(e) => update(i, { joinPhrase: e.target.value === "" ? null : e.target.value })}
              className="h-8 w-20 bg-background/60 text-xs"
            />
            <div className="flex">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                aria-label="Move up"
                disabled={disabled || i === 0}
                onClick={() => move(i, i - 1)}
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                aria-label="Move down"
                disabled={disabled || i === value.length - 1}
                onClick={() => move(i, i + 1)}
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-rose-300"
                aria-label="Remove artist"
                disabled={disabled || value.length <= 1}
                onClick={() => onChange(value.filter((_, j) => j !== i))}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 text-xs"
          disabled={disabled}
          onClick={() => onChange([...value, { artistId: "", role: "primary", joinPhrase: null }])}
        >
          <Plus className="h-3.5 w-3.5" /> Add artist
        </Button>
        {preview && (
          <p className="min-w-0 truncate text-xs text-muted-foreground">
            Shows as: <span className="font-medium text-white">{preview}</span>
          </p>
        )}
      </div>
    </div>
  );
}
