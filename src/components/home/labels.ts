/** Card badge for each album type ("Album · Artist"). */
export const ALBUM_TYPE_LABEL: Record<string, string> = {
  ALBUM: "Album",
  EP: "EP",
  SINGLE: "Single",
  COMPILATION: "Compilation",
  MIXTAPE: "Mixtape",
};

export function albumTypeLabel(type: string | null | undefined): string {
  return (type && ALBUM_TYPE_LABEL[type]) || "Album";
}

/** Stable keys for skeleton placeholders (avoids index keys). */
export function slots(count: number, prefix = "slot"): string[] {
  return Array.from({ length: count }, (_, n) => `${prefix}-${n}`);
}
