import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { PodcastCard, PodcastEpisodeItem } from "@/lib/podcast-track";

export interface PodcastDetail extends Omit<PodcastCard, "_count"> {
  description: string | null;
  websiteUrl: string | null;
  language: string | null;
  lastFetchedAt: string | null;
  subscribed: boolean;
  subscriberCount: number;
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok)
    throw new Error(
      (await res.json().catch(() => null))?.message || "Request failed",
    );
  return res.json();
}

export function usePodcastLibrary(enabled = true) {
  return useQuery({
    queryKey: ["podcasts", "library"],
    queryFn: () =>
      getJson<{
        subscriptions: PodcastCard[];
        continueListening: PodcastEpisodeItem[];
        latestEpisodes: PodcastEpisodeItem[];
      }>("/api/podcasts/library"),
    enabled,
  });
}

export function usePodcasts(q: string) {
  return useQuery({
    queryKey: ["podcasts", "browse", q],
    queryFn: () =>
      getJson<{ podcasts: PodcastCard[]; total: number }>(
        `/api/podcasts?limit=96${q ? `&q=${encodeURIComponent(q)}` : ""}`,
      ),
  });
}

export function usePodcast(
  id: string,
  order: "newest" | "oldest",
  limit: number,
) {
  return useQuery({
    queryKey: ["podcasts", "detail", id, order, limit],
    queryFn: () =>
      getJson<{
        podcast: PodcastDetail;
        episodes: PodcastEpisodeItem[];
        total: number;
      }>(`/api/podcasts/${id}?limit=${limit}&order=${order}`),
    placeholderData: (prev) => prev,
  });
}

export function useSubscribe(podcastId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (subscribe: boolean) => {
      const res = await fetch(`/api/podcasts/${podcastId}/subscribe`, {
        method: subscribe ? "POST" : "DELETE",
      });
      if (!res.ok) throw new Error("Could not update subscription");
      return res.json();
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["podcasts"] }),
  });
}

export function useMarkPlayed() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      episodeId,
      completed,
    }: {
      episodeId: string;
      completed: boolean;
    }) => {
      const res = await fetch(`/api/podcasts/episodes/${episodeId}/progress`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ position: 0, completed }),
      });
      if (!res.ok) throw new Error("Could not update episode");
      return res.json();
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["podcasts"] }),
  });
}
