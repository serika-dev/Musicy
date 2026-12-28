const LABELS: Record<string, string> = {
  ALBUM: "Album",
  EP: "EP",
  SINGLE: "Single",
  COMPILATION: "Compilation",
  MIXTAPE: "Mixtape",
};

export const albumLabel = (type: string | null | undefined) =>
  LABELS[type ?? ""] ?? "Album";

/** "2023 · EP" */
export const albumMeta = (album: {
  releaseDate?: string | null;
  albumType?: string;
}) =>
  [
    album.releaseDate && new Date(album.releaseDate).getFullYear(),
    albumLabel(album.albumType),
  ]
    .filter(Boolean)
    .join(" · ");
