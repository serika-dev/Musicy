"use client";

import { shuffled } from "@/lib/shuffle";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Clock,
  Music,
  Save,
} from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ArtPage, ArtHero, ArtHeroSkeleton } from "@/components/art-page";
import { GlassButton } from "@/components/glass-button";
import { EmptyState } from "@/components/shared/empty-state";
import { TrackListSkeleton } from "@/components/shared/skeletons";
import { TrackListItem } from "@/components/track-list-item";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { formatDuration } from "@/lib/utils";
import type { Track } from "@/types/track";

interface DailyMix {
  id: string;
  name: string;
  description: string;
  coverImageUrl?: string;
  mixType: string;
  createdDate: string;
  expiresAt?: string;
  canSave?: boolean;
  user?: {
    id: string;
    displayName?: string;
    username?: string;
  };
  tracks: Track[];
}

export default function DailyMixPage() {
  const params = useParams();
  const mixId = params.id as string;
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [playlistName, setPlaylistName] = useState("");
  const [playlistDescription, setPlaylistDescription] = useState("");

  const {
    playTrack,
    isCurrentTrack,
    isPlaying,
    currentTrack,
    togglePlayPause,
    isShuffle,
    toggleShuffle,
  } = useMusicPlayer();

  const {
    data: dailyMix,
    isLoading,
    error,
  } = useQuery<DailyMix>({
    queryKey: ["dailyMix", mixId],
    queryFn: async () => {
      const response = await fetch(`/api/daily-mixes/${mixId}`);
      if (!response.ok) {
        if (response.status === 404) {
          throw new Error("Daily mix not found");
        }
        if (response.status === 410) {
          throw new Error("Daily mix has expired");
        }
        throw new Error("Failed to fetch daily mix");
      }
      return response.json();
    },
  });

  const savePlaylistMutation = useMutation({
    mutationFn: async ({
      name,
      description,
    }: {
      name: string;
      description: string;
    }) => {
      const response = await fetch(`/api/daily-mixes/${mixId}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          playlistName: name,
          description: description,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to save playlist");
      }

      return response.json();
    },
    onSuccess: (data) => {
      console.log("Playlist saved successfully:", data);
      setIsDialogOpen(false);
      setPlaylistName("");
      setPlaylistDescription("");
      // You might want to show a success toast here
      alert(`Successfully saved as playlist: ${data.playlist.name}`);
    },
    onError: (error) => {
      console.error("Error saving playlist:", error);
      alert(`Failed to save playlist: ${error.message}`);
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-8">
        <ArtHeroSkeleton />
        <TrackListSkeleton count={8} />
      </div>
    );
  }

  if (error || !dailyMix) {
    const expired = error?.message === "Daily mix has expired";
    return (
      <EmptyState
        icon={expired ? <Clock /> : <Music />}
        title={expired ? "Mix expired" : "Daily mix not found"}
        description={
          expired
            ? "This daily mix has expired. Check out today's fresh mixes!"
            : "This daily mix doesn't exist or is not available."
        }
        action={<Button onClick={() => window.history.back()}>Go back</Button>}
      />
    );
  }

  const handleSavePlaylist = () => {
    if (!playlistName.trim()) {
      alert("Please enter a playlist name");
      return;
    }

    savePlaylistMutation.mutate({
      name: playlistName.trim(),
      description: playlistDescription.trim(),
    });
  };

  // Set default playlist name when dialog opens
  const handleDialogOpen = () => {
    if (!playlistName) {
      setPlaylistName(`${dailyMix?.name} - ${new Date().toLocaleDateString()}`);
      setPlaylistDescription(`Saved from ${dailyMix?.name}`);
    }
    setIsDialogOpen(true);
  };

  const totalDuration =
    dailyMix.tracks?.reduce((acc, track) => acc + (track.duration || 0), 0) ||
    0;
  const firstTrack = dailyMix.tracks?.[0];
  const artwork =
    dailyMix.coverImageUrl ||
    firstTrack?.coverImageUrl ||
    firstTrack?.album?.coverImageUrl;
  const expiresAt = dailyMix.expiresAt ? new Date(dailyMix.expiresAt) : null;

  const isMixCurrent =
    !!currentTrack &&
    !!dailyMix.tracks?.some((t) => t.id === currentTrack.id);
  const context = {
    type: "daily-mix" as const,
    id: dailyMix.id,
    name: dailyMix.name,
  };

  const handleShuffle = () => {
    const { tracks } = dailyMix;
    if (!tracks?.length) return;
    if (!isShuffle) toggleShuffle();
    const order = shuffled(tracks, currentTrack?.id);
    playTrack(order[0], order, context);
  };

  return (
    <ArtPage
      artwork={artwork}
      menu={{ kind: "mix", id: dailyMix.id }}
      className="relative flex flex-col space-y-6"
    >
      <ArtHero
        title={dailyMix.name}
        artwork={artwork}
        tags={["Daily Mix"]}
        subtitle={dailyMix.description}
        meta={[
          `${dailyMix.tracks?.length || 0} tracks`,
          formatDuration(totalDuration),
          expiresAt && `Until ${expiresAt.toLocaleDateString()}`,
        ]}
        isPlaying={isMixCurrent && isPlaying}
        canPlay={!!dailyMix.tracks?.length}
        onPlay={
          isMixCurrent
            ? togglePlayPause
            : () => playTrack(dailyMix.tracks[0], dailyMix.tracks, context)
        }
        onShuffle={handleShuffle}
        actions={
          dailyMix.canSave && (
            <GlassButton aria-label="Save mix to library" onClick={handleDialogOpen}>
              <Save />
            </GlassButton>
          )
        }
      />
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-md rounded-[2rem] border-white/10 shadow-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-2xl font-black mb-2">
              Save Mix to Library
            </DialogTitle>
            <DialogDescription>
              Save this daily mix as a playlist in your library.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label
                htmlFor="mix-playlist-name"
                className="text-xs font-black uppercase text-foreground/40 tracking-widest block mb-2"
              >
                Playlist Name
              </label>
              <Input
                id="mix-playlist-name"
                value={playlistName}
                onChange={(e) => setPlaylistName(e.target.value)}
                className="h-12 rounded-xl font-medium bg-white/5 border-white/10 focus-visible:ring-primary/50"
              />
            </div>
            <div>
              <label
                htmlFor="mix-playlist-desc"
                className="text-xs font-black uppercase text-foreground/40 tracking-widest block mb-2"
              >
                Description
              </label>
              <Textarea
                id="mix-playlist-desc"
                value={playlistDescription}
                onChange={(e) => setPlaylistDescription(e.target.value)}
                className="rounded-xl font-medium bg-white/5 border-white/10 focus-visible:ring-primary/50 resize-none"
                rows={3}
              />
            </div>
            <Button
              size="lg"
              className="w-full rounded-xl font-bold font-lg h-12"
              onClick={handleSavePlaylist}
              disabled={
                savePlaylistMutation.isPending || !playlistName.trim()
              }
            >
              {savePlaylistMutation.isPending
                ? "Saving..."
                : "Save Playlist"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <div className="space-y-6">
        <div className="space-y-1">
          {dailyMix.tracks && dailyMix.tracks.length > 0 ? (
            dailyMix.tracks.map((track, index) => (
              <div
                key={track.id}
                className="flex items-center group/item hover:bg-white/5 rounded-2xl transition-colors pr-2"
              >
                <div className="w-10 text-center text-xs font-bold text-muted-foreground group-hover/item:text-foreground shrink-0">
                  {index + 1}
                </div>
                <div className="flex-1 overflow-hidden">
                  <TrackListItem
                    track={track}
                    isCurrentTrack={isCurrentTrack(track.id)}
                    isPlaying={isCurrentTrack(track.id) && isPlaying}
                    onPlay={() =>
                      playTrack(track, dailyMix.tracks, {
                        type: "daily-mix",
                        id: dailyMix.id,
                        name: dailyMix.name,
                      })
                    }
                    showAddButton={true}
                    className="bg-transparent hover:bg-transparent border-none py-4"
                  />
                </div>
              </div>
            ))
          ) : (
            <EmptyState icon={<Music />} title="This mix is empty" />
          )}
        </div>
      </div>
    </ArtPage>
  );
}
