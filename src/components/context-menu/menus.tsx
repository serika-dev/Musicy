"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CircleCheck,
  CircleMinus,
  CirclePlus,
  Code,
  Copy,
  Disc3,
  ExternalLink,
  Heart,
  HeartOff,
  History,
  Link as LinkIcon,
  ListEnd,
  ListPlus,
  ListStart,
  Mic,
  Music,
  Play,
  Plus,
  RefreshCw,
  Share2,
  SquareArrowOutUpRight,
  UserCheck,
  UserMinus,
  UserPlus,
  UserRound,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { useAlbum, useTrack } from "@/hooks/useAlbums";
import {
  useFollowArtist,
  useIsArtistFollowed,
  useUnfollowArtist,
} from "@/hooks/useArtistFollow";
import { useArtist } from "@/hooks/useArtists";
import {
  useIsTrackLiked,
  useLikeTrack,
  useUnlikeTrack,
} from "@/hooks/useLikedSongs";
import {
  useAddToPlaylist,
  useCreatePlaylist,
  usePlaylist,
  usePlaylists,
} from "@/hooks/usePlaylist";
import {
  useMarkPlayed,
  usePodcastLibrary,
  useSubscribe,
} from "@/hooks/usePodcasts";
import { useAlbumSaved, useToggleSaveAlbum } from "@/hooks/useSavedAlbums";
import { episodeToTrack, type PodcastEpisodeItem } from "@/lib/podcast-track";
import type { Track } from "@/types/track";
import type { MenuEntry, MenuExtras, MenuTarget } from "./types";

// ------------------------------------------------------------------ helpers

const sep = (id: string): MenuEntry => ({ type: "separator", id });

function absolute(path: string) {
  return new URL(path, window.location.origin).toString();
}

async function copyText(text: string, what = "Link") {
  await navigator.clipboard.writeText(text);
  toast.success(`${what} copied to clipboard`);
}

function openInNewTab(path: string) {
  window.open(absolute(path), "_blank", "noopener");
}

/** Tracks from /api/tracks/:id carry an API stream URL the player mustn't use. */
function playable(track: Track): Track {
  if (track.podcast) return track;
  const {
    streamUrl: _streamUrl,
    renditions: _renditions,
    ...rest
  } = track as Track & { renditions?: unknown };
  return rest;
}

type EmbedType = "track" | "album" | "artist" | "playlist";

function shareEntries(path: string, embed?: EmbedType): MenuEntry {
  const entries: MenuEntry[] = [
    {
      type: "item",
      id: "copy-link",
      label: "Copy link",
      icon: LinkIcon,
      onSelect: () => copyText(absolute(path)),
    },
  ];
  if (embed) {
    entries.push({
      type: "item",
      id: "copy-embed",
      label: "Copy embed code",
      icon: Code,
      onSelect: () => {
        const id = path.split("/").pop();
        const src = absolute(`/embed/${embed}s/${id}`);
        return copyText(
          `<iframe width="100%" height="152" style="border-radius: 12px" frameborder="0" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" src="${src}"></iframe>`,
          "Embed code",
        );
      },
    });
  }
  return {
    type: "submenu",
    id: "share",
    label: "Share",
    icon: Share2,
    entries,
  };
}

function newTabEntry(path: string): MenuEntry {
  return {
    type: "item",
    id: "new-tab",
    label: "Open in new tab",
    icon: SquareArrowOutUpRight,
    onSelect: () => openInNewTab(path),
  };
}

interface FeedShape {
  recentlyPlayed?: Track[];
  recentlyPlayedItems?: (
    | { type: "album"; album: { id: string } }
    | { type: "track"; track: { id: string } }
  )[];
}

/** "Remove from recently played", with the home feed updated at once. */
function useRecentEntry(recentKey?: string): MenuEntry[] {
  const qc = useQueryClient();
  if (!recentKey) return [];
  return [
    sep("recent-sep"),
    {
      type: "item",
      id: "remove-recent",
      label: "Remove from recently played",
      icon: History,
      danger: true,
      onSelect: async () => {
        const previous = qc.getQueryData<FeedShape>(["user-feed"]);
        const [kind, id] = recentKey.split(":");
        if (previous) {
          qc.setQueryData<FeedShape>(["user-feed"], {
            ...previous,
            recentlyPlayedItems: previous.recentlyPlayedItems?.filter((item) =>
              item.type === "album"
                ? !(kind === "album" && item.album.id === id)
                : !(kind === "track" && item.track.id === id),
            ),
            recentlyPlayed: previous.recentlyPlayed?.filter(
              (t) =>
                !(kind === "track" && t.id === id) &&
                !(kind === "album" && t.album?.id === id),
            ),
          });
        }
        const res = await fetch(
          `/api/user/recently-played?key=${encodeURIComponent(recentKey)}`,
          { method: "DELETE" },
        );
        if (!res.ok) {
          if (previous) qc.setQueryData(["user-feed"], previous);
          throw new Error("Couldn't remove it from recently played");
        }
        toast.success("Removed from recently played");
        qc.invalidateQueries({ queryKey: ["user-feed"] });
      },
    },
  ];
}

function extraEntries(extras?: MenuExtras): MenuEntry[] {
  if (!extras?.entries?.length) return [];
  return [sep("extras-sep"), ...extras.entries];
}

function queueEntries(
  tracks: Track[] | undefined,
  enqueue: (tracks: Track[], mode: "next" | "end") => void,
): MenuEntry[] {
  const ready = !!tracks && tracks.length > 0;
  return [
    {
      type: "item",
      id: "play-next",
      label: "Play next",
      icon: ListStart,
      disabled: !ready,
      onSelect: () => {
        if (!tracks) return;
        enqueue(tracks, "next");
        toast.success(
          tracks.length === 1
            ? "Playing next"
            : `${tracks.length} songs playing next`,
        );
      },
    },
    {
      type: "item",
      id: "add-queue",
      label: "Add to queue",
      icon: ListEnd,
      disabled: !ready,
      onSelect: () => {
        if (!tracks) return;
        enqueue(tracks, "end");
        toast.success(
          tracks.length === 1
            ? "Added to queue"
            : `${tracks.length} songs added to queue`,
        );
      },
    },
  ];
}

// ------------------------------------------------------------------ track

export function useTrackMenu(
  target: Extract<MenuTarget, { kind: "track" }>,
  extras?: MenuExtras,
): MenuEntry[] {
  const router = useRouter();
  const { data: session } = useSession();
  const signedIn = !!session?.user;
  const { playTrack, enqueue } = useMusicPlayer();
  const { data: fetched } = useTrack(target.track ? "" : target.id);
  const track =
    target.track ?? (fetched ? playable(fetched as Track) : undefined);
  const { data: liked } = useIsTrackLiked(signedIn ? target.id : "");
  const like = useLikeTrack();
  const unlike = useUnlikeTrack();
  const { data: playlistsData, isLoading: playlistsLoading } = usePlaylists(
    true,
    50,
    0,
    signedIn,
  );
  const createPlaylist = useCreatePlaylist();
  const addToPlaylist = useAddToPlaylist();
  const recent = useRecentEntry(extras?.recentKey);

  const path = `/tracks/${target.id}`;
  const playlists = (
    (
      playlistsData as
        | { playlists?: { id: string; name: string; owner?: { id: string } }[] }
        | undefined
    )?.playlists ?? []
  ).filter((p) => !p.owner || p.owner.id === session?.user?.id);

  const addTo = async (playlistId: string, name: string) => {
    await addToPlaylist.mutateAsync({ playlistId, trackId: target.id });
    toast.success(`Added to ${name}`);
  };

  return [
    {
      type: "item",
      id: "play",
      label: "Play",
      icon: Play,
      disabled: !track,
      onSelect: () => track && playTrack(track),
    },
    ...queueEntries(track ? [track] : undefined, enqueue),
    sep("lib-sep"),
    ...(signedIn
      ? ([
          liked
            ? {
                type: "item",
                id: "unlike",
                label: "Remove from Liked Songs",
                icon: HeartOff,
                onSelect: async () => {
                  await unlike.mutateAsync(target.id);
                  toast.success("Removed from Liked Songs");
                },
              }
            : {
                type: "item",
                id: "like",
                label: "Save to Liked Songs",
                icon: Heart,
                onSelect: async () => {
                  await like.mutateAsync(target.id);
                  toast.success("Added to Liked Songs");
                },
              },
          {
            type: "submenu",
            id: "add-playlist",
            label: "Add to playlist",
            icon: ListPlus,
            loading: playlistsLoading,
            entries: [
              {
                type: "item",
                id: "new-playlist",
                label: "New playlist",
                icon: Plus,
                onSelect: async () => {
                  const name = track?.title ?? "New playlist";
                  const created = await createPlaylist.mutateAsync({
                    name,
                    isPublic: false,
                  });
                  await addToPlaylist.mutateAsync({
                    playlistId: created.id,
                    trackId: target.id,
                  });
                  toast.success(`Added to ${name}`);
                  router.push(`/playlists/${created.id}`);
                },
              },
              ...(playlists.length > 0 ? [sep("pl-sep")] : []),
              ...playlists.map(
                (p): MenuEntry => ({
                  type: "item",
                  id: `pl-${p.id}`,
                  label: p.name,
                  onSelect: () => addTo(p.id, p.name),
                }),
              ),
            ],
          },
        ] satisfies MenuEntry[])
      : []),
    sep("go-sep"),
    {
      type: "item",
      id: "go-artist",
      label: "Go to artist",
      icon: UserRound,
      disabled: !track?.artist?.id,
      onSelect: () => track && router.push(`/artists/${track.artist.id}`),
    },
    {
      type: "item",
      id: "go-album",
      label: "Go to album",
      icon: Disc3,
      disabled: !track?.album?.id,
      onSelect: () => track?.album && router.push(`/albums/${track.album.id}`),
    },
    {
      type: "item",
      id: "go-song",
      label: "Go to song",
      icon: Music,
      onSelect: () => router.push(path),
    },
    sep("share-sep"),
    shareEntries(path, "track"),
    newTabEntry(path),
    ...extraEntries(extras),
    ...recent,
  ];
}

// ------------------------------------------------------------------ album

export function useAlbumMenu(id: string, extras?: MenuExtras): MenuEntry[] {
  const router = useRouter();
  const { data: session } = useSession();
  const signedIn = !!session?.user;
  const { playTrack, enqueue } = useMusicPlayer();
  const { data: album } = useAlbum(id);
  const { data: saved } = useAlbumSaved(id, signedIn);
  const toggleSave = useToggleSaveAlbum(id);
  const recent = useRecentEntry(extras?.recentKey);
  const tracks = album?.tracks as Track[] | undefined;
  const isSaved = !!(saved as { saved?: boolean } | undefined)?.saved;
  const path = `/albums/${id}`;

  return [
    {
      type: "item",
      id: "play",
      label: "Play",
      icon: Play,
      disabled: !tracks?.length,
      onSelect: () => {
        if (tracks?.length)
          playTrack(tracks[0], tracks, {
            type: "album",
            id,
            name: album?.title,
          });
      },
    },
    ...queueEntries(tracks, enqueue),
    sep("lib-sep"),
    ...(signedIn
      ? [
          {
            type: "item",
            id: "save",
            label: isSaved
              ? "Remove from Your Library"
              : "Save to Your Library",
            icon: isSaved ? CircleCheck : CirclePlus,
            onSelect: async () => {
              await toggleSave.mutateAsync(!isSaved);
              toast.success(
                isSaved ? "Removed from Your Library" : "Saved to Your Library",
              );
            },
          } satisfies MenuEntry,
        ]
      : []),
    {
      type: "item",
      id: "go-artist",
      label: "Go to artist",
      icon: UserRound,
      disabled: !album?.artist?.id,
      onSelect: () => album && router.push(`/artists/${album.artist.id}`),
    },
    sep("share-sep"),
    shareEntries(path, "album"),
    newTabEntry(path),
    ...extraEntries(extras),
    ...recent,
  ];
}

// ------------------------------------------------------------------ artist

export function useArtistMenu(id: string, extras?: MenuExtras): MenuEntry[] {
  const { data: session } = useSession();
  const signedIn = !!session?.user;
  const { playTrack, enqueue } = useMusicPlayer();
  const { data: artist } = useArtist(id);
  const { data: following } = useIsArtistFollowed(signedIn ? id : "");
  const follow = useFollowArtist();
  const unfollow = useUnfollowArtist();
  const top = (artist as { tracks?: Track[] } | undefined)?.tracks?.slice(
    0,
    10,
  );
  const path = `/artists/${id}`;

  return [
    {
      type: "item",
      id: "play",
      label: "Play top songs",
      icon: Play,
      disabled: !top?.length,
      onSelect: () => {
        if (top?.length)
          playTrack(top[0], top, {
            type: "standalone",
            name: `${artist?.name ?? "Artist"} - Top Tracks`,
          });
      },
    },
    ...queueEntries(top, enqueue).slice(1),
    ...(signedIn
      ? [
          sep("follow-sep"),
          following
            ? ({
                type: "item",
                id: "unfollow",
                label: "Unfollow",
                icon: UserMinus,
                onSelect: async () => {
                  await unfollow.mutateAsync(id);
                  toast.success(`Unfollowed ${artist?.name ?? "artist"}`);
                },
              } satisfies MenuEntry)
            : ({
                type: "item",
                id: "follow",
                label: "Follow",
                icon: UserPlus,
                onSelect: async () => {
                  await follow.mutateAsync(id);
                  toast.success(`Following ${artist?.name ?? "artist"}`);
                },
              } satisfies MenuEntry),
        ]
      : []),
    sep("share-sep"),
    shareEntries(path, "artist"),
    newTabEntry(path),
    ...extraEntries(extras),
  ];
}

// ------------------------------------------------------------------ playlist

export function usePlaylistMenu(id: string, extras?: MenuExtras): MenuEntry[] {
  const { playTrack, enqueue } = useMusicPlayer();
  const { data: playlist } = usePlaylist(id);
  const tracks = (
    playlist as { tracks?: { track: Track }[] } | undefined
  )?.tracks?.map((pt) => pt.track);
  const name = (playlist as { name?: string } | undefined)?.name;
  const path = `/playlists/${id}`;

  return [
    {
      type: "item",
      id: "play",
      label: "Play",
      icon: Play,
      disabled: !tracks?.length,
      onSelect: () => {
        if (tracks?.length)
          playTrack(tracks[0], tracks, { type: "playlist", id, name });
      },
    },
    ...queueEntries(tracks, enqueue),
    sep("share-sep"),
    shareEntries(path, "playlist"),
    newTabEntry(path),
    ...extraEntries(extras),
  ];
}

// ------------------------------------------------------------------ daily mix

export function useMixMenu(id: string, extras?: MenuExtras): MenuEntry[] {
  const { playTrack, enqueue } = useMusicPlayer();
  const { data: mix } = useQuery<{ name?: string; tracks?: Track[] }>({
    queryKey: ["dailyMix", id],
    queryFn: async () => {
      const res = await fetch(`/api/daily-mixes/${id}`);
      if (!res.ok) throw new Error("Failed to fetch daily mix");
      return res.json();
    },
  });
  const tracks = mix?.tracks;
  const path = `/daily-mixes/${id}`;

  return [
    {
      type: "item",
      id: "play",
      label: "Play",
      icon: Play,
      disabled: !tracks?.length,
      onSelect: () => {
        if (tracks?.length)
          playTrack(tracks[0], tracks, {
            type: "daily-mix",
            id,
            name: mix?.name,
          });
      },
    },
    ...queueEntries(tracks, enqueue),
    sep("share-sep"),
    shareEntries(path),
    newTabEntry(path),
    ...extraEntries(extras),
  ];
}

// ------------------------------------------------------------------ podcast

export function usePodcastMenu(id: string, extras?: MenuExtras): MenuEntry[] {
  const router = useRouter();
  const { data: session } = useSession();
  const signedIn = !!session?.user;
  const { data: library } = usePodcastLibrary(signedIn);
  const subscribe = useSubscribe(id);
  const following = !!library?.subscriptions.some((p) => p.id === id);
  const path = `/podcasts/${id}`;

  return [
    {
      type: "item",
      id: "open",
      label: "Go to show",
      icon: Mic,
      onSelect: () => router.push(path),
    },
    ...(signedIn
      ? [
          following
            ? ({
                type: "item",
                id: "unfollow",
                label: "Unfollow",
                icon: CircleMinus,
                onSelect: async () => {
                  await subscribe.mutateAsync(false);
                  toast.success("Unfollowed show");
                },
              } satisfies MenuEntry)
            : ({
                type: "item",
                id: "follow",
                label: "Follow",
                icon: UserCheck,
                onSelect: async () => {
                  await subscribe.mutateAsync(true);
                  toast.success("Following show");
                },
              } satisfies MenuEntry),
        ]
      : []),
    sep("share-sep"),
    shareEntries(path),
    newTabEntry(path),
    ...extraEntries(extras),
  ];
}

// ------------------------------------------------------------------ episode

export function useEpisodeMenu(
  episode: PodcastEpisodeItem,
  extras?: MenuExtras,
): MenuEntry[] {
  const router = useRouter();
  const qc = useQueryClient();
  const { data: session } = useSession();
  const signedIn = !!session?.user;
  const { playTrack, enqueue } = useMusicPlayer();
  const markPlayed = useMarkPlayed();
  const completed = episode.progress?.completed ?? false;
  const started = (episode.progress?.position ?? 0) > 0 && !completed;
  const path = `/podcasts/${episode.podcast.id}`;
  const track = episodeToTrack(episode);

  return [
    {
      type: "item",
      id: "play",
      label: started ? "Resume" : "Play",
      icon: Play,
      onSelect: () =>
        playTrack(track, [track], {
          type: "podcast",
          id: episode.podcast.id,
          name: episode.podcast.title,
        }),
    },
    ...queueEntries([track], enqueue),
    ...(signedIn
      ? [
          sep("played-sep"),
          {
            type: "item",
            id: "mark",
            label: completed ? "Mark as unplayed" : "Mark as played",
            icon: CheckCircle2,
            onSelect: async () => {
              await markPlayed.mutateAsync({
                episodeId: episode.id,
                completed: !completed,
              });
            },
          } satisfies MenuEntry,
          ...(extras?.continueListening || started
            ? [
                {
                  type: "item",
                  id: "forget",
                  label: "Remove from Continue listening",
                  icon: History,
                  danger: true,
                  onSelect: async () => {
                    const res = await fetch(
                      `/api/podcasts/episodes/${episode.id}/progress`,
                      { method: "DELETE" },
                    );
                    if (!res.ok)
                      throw new Error(
                        "Couldn't remove it from Continue listening",
                      );
                    toast.success("Removed from Continue listening");
                    qc.invalidateQueries({ queryKey: ["podcasts"] });
                  },
                } satisfies MenuEntry,
              ]
            : []),
        ]
      : []),
    sep("go-sep"),
    {
      type: "item",
      id: "go-show",
      label: "Go to show",
      icon: Mic,
      onSelect: () => router.push(path),
    },
    shareEntries(path),
    ...extraEntries(extras),
  ];
}

// ------------------------------------------------------------------ links & page

export function linkMenu(
  href: string,
  router: ReturnType<typeof useRouter>,
  extras?: MenuExtras,
): MenuEntry[] {
  const url = new URL(href, window.location.href);
  const internal = url.origin === window.location.origin;
  return [
    {
      type: "item",
      id: "open",
      label: "Open",
      icon: ArrowRight,
      onSelect: () => {
        if (internal) router.push(url.pathname + url.search + url.hash);
        else window.open(url.toString(), "_blank", "noopener");
      },
    },
    ...(internal
      ? [
          {
            type: "item",
            id: "new-tab",
            label: "Open in new tab",
            icon: SquareArrowOutUpRight,
            onSelect: () => {
              window.open(url.toString(), "_blank", "noopener");
            },
          } satisfies MenuEntry,
        ]
      : []),
    {
      type: "item",
      id: "copy",
      label: "Copy link address",
      icon: internal ? LinkIcon : ExternalLink,
      onSelect: () => copyText(url.toString()),
    },
    ...extraEntries(extras),
  ];
}

export function pageMenu(
  router: ReturnType<typeof useRouter>,
  selection?: string,
): MenuEntry[] {
  return [
    ...(selection
      ? [
          {
            type: "item",
            id: "copy-sel",
            label: "Copy",
            icon: Copy,
            onSelect: () => copyText(selection, "Text"),
          } satisfies MenuEntry,
          sep("sel-sep"),
        ]
      : []),
    {
      type: "item",
      id: "back",
      label: "Back",
      icon: ArrowLeft,
      onSelect: () => router.back(),
    },
    {
      type: "item",
      id: "forward",
      label: "Forward",
      icon: ArrowRight,
      onSelect: () => router.forward(),
    },
    {
      type: "item",
      id: "reload",
      label: "Reload",
      icon: RefreshCw,
      onSelect: () => window.location.reload(),
    },
    sep("page-sep"),
    {
      type: "item",
      id: "copy-page",
      label: "Copy page link",
      icon: LinkIcon,
      onSelect: () => copyText(window.location.href),
    },
  ];
}
