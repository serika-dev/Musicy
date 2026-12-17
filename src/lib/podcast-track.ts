/** Client-safe: turn podcast episodes into player Tracks. */
import type { Track } from "@/types/track";

export interface EpisodeProgress {
  position: number;
  completed: boolean;
}

export interface PodcastEpisodeItem {
  id: string;
  title: string;
  description: string | null;
  audioUrl: string;
  duration: number;
  publishedAt: string | null;
  imageUrl: string | null;
  season: number | null;
  episodeNumber: number | null;
  explicit: boolean;
  podcast: {
    id: string;
    title: string;
    author: string | null;
    imageUrl: string | null;
  };
  progress: EpisodeProgress | null;
}

export interface PodcastCard {
  id: string;
  title: string;
  author: string | null;
  imageUrl: string | null;
  categories: string[];
  explicit: boolean;
  subscribed?: boolean;
  _count: { episodes: number };
}

export function episodeToTrack(ep: PodcastEpisodeItem): Track {
  const resumeAt =
    ep.progress && !ep.progress.completed && ep.progress.position > 0
      ? ep.progress.position
      : 0;
  return {
    id: `episode_${ep.id}`,
    title: ep.title,
    duration: ep.duration,
    coverImageUrl: ep.podcast.imageUrl ?? undefined,
    filePath: ep.audioUrl,
    format: "MP3",
    streamUrl: ep.audioUrl,
    resumeAt,
    podcast: { id: ep.podcast.id, title: ep.podcast.title, episodeId: ep.id },
    artist: { id: ep.podcast.id, name: ep.podcast.title },
    album: {
      id: ep.podcast.id,
      title: ep.podcast.title,
      coverImageUrl: ep.podcast.imageUrl ?? undefined,
    },
  };
}

export function formatEpisodeDuration(seconds: number): string {
  if (!seconds) return "";
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  return h > 0 ? `${h} hr ${m} min` : `${m} min`;
}

export function formatEpisodeDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}
