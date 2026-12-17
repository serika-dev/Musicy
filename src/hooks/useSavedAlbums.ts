import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export interface SavedAlbum {
  id: string;
  title: string;
  coverImageUrl: string | null;
  albumType: string;
  releaseDate: string | null;
  savedAt: string;
  artist: { id: string; name: string; verified: boolean };
  _count: { tracks: number };
}

export function useSavedAlbums(enabled = true, limit = 50) {
  return useQuery<{ albums: SavedAlbum[]; total: number }>({
    queryKey: ["saved-albums", limit],
    queryFn: async () => {
      const res = await fetch(`/api/user/saved-albums?limit=${limit}`);
      if (!res.ok) throw new Error("Failed to fetch saved albums");
      return res.json();
    },
    enabled,
  });
}

export function useAlbumSaved(albumId: string | undefined, enabled = true) {
  return useQuery<{ saved: boolean }>({
    queryKey: ["album-saved", albumId],
    queryFn: async () => {
      const res = await fetch(`/api/albums/${albumId}/save`);
      if (!res.ok) throw new Error("Failed to check saved album");
      return res.json();
    },
    enabled: enabled && !!albumId,
  });
}

export function useToggleSaveAlbum(albumId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (save: boolean) => {
      const res = await fetch(`/api/albums/${albumId}/save`, {
        method: save ? "POST" : "DELETE",
      });
      if (!res.ok) throw new Error("Could not update Your Library");
      return (await res.json()) as { saved: boolean };
    },
    onMutate: async (save) => {
      await qc.cancelQueries({ queryKey: ["album-saved", albumId] });
      const previous = qc.getQueryData(["album-saved", albumId]);
      qc.setQueryData(["album-saved", albumId], { saved: save });
      return { previous };
    },
    onError: (_e, _save, ctx) => {
      qc.setQueryData(["album-saved", albumId], ctx?.previous);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["album-saved", albumId] });
      qc.invalidateQueries({ queryKey: ["saved-albums"] });
    },
  });
}
