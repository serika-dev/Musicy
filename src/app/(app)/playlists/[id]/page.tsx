"use client";

import { shuffled } from "@/lib/shuffle";
import {
  Edit,
  ImageUp,
  Music,
  Share,
  Trash2,
} from "lucide-react";
import { useParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { useRef, useState } from "react";
import { ArtPage, ArtHero, ArtHeroSkeleton } from "@/components/art-page";
import { GlassButton } from "@/components/glass-button";
import { ShareMenu } from "@/components/share-menu";
import { EmptyState } from "@/components/shared/empty-state";
import { TrackListSkeleton } from "@/components/shared/skeletons";
import { TrackListItem } from "@/components/track-list-item";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useMusicPlayer } from "@/contexts/music-player-context";
import {
  useDeletePlaylist,
  usePlaylist,
  useRemoveFromPlaylist,
  useUpdatePlaylist,
} from "@/hooks/usePlaylist";
import { formatDuration } from "@/lib/utils";

export default function PlaylistPage() {
  const params = useParams();
  const { data: session } = useSession();
  const playlistId = params.id as string;

  const { data: playlist, isLoading, error } = usePlaylist(playlistId);
  const {
    playTrack,
    isCurrentTrack,
    isPlaying,
    currentTrack,
    togglePlayPause,
    isShuffle,
    toggleShuffle,
  } = useMusicPlayer();

  const deletePlaylistMutation = useDeletePlaylist();
  const updatePlaylistMutation = useUpdatePlaylist();
  const removeTrackMutation = useRemoveFromPlaylist();

  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [editForm, setEditForm] = useState({
    name: "",
    description: "",
    isPublic: false,
  });

  if (isLoading) {
    return (
      <div className="space-y-8">
        <ArtHeroSkeleton />
        <TrackListSkeleton count={8} />
      </div>
    );
  }

  if (error || !playlist) {
    return (
      <EmptyState
        icon={<Music />}
        title="Playlist not found"
        description="This playlist doesn't exist or you don't have permission to view it."
        action={<Button onClick={() => window.history.back()}>Go back</Button>}
      />
    );
  }

  // A playlist without its own cover borrows its first song's.
  const firstTrack = playlist.tracks?.[0]?.track;
  const artwork =
    playlist.coverImageUrl ||
    firstTrack?.coverImageUrl ||
    firstTrack?.album?.coverImageUrl;
  const isOwner = session?.user.id === playlist.owner.id;
  const totalDuration =
    playlist.tracks?.reduce((acc, track) => acc + track.track.duration, 0) || 0;

  const handlePlayAll = () => {
    if (playlist.tracks && playlist.tracks.length > 0) {
      const trackList = playlist.tracks.map((pt) => pt.track);
      playTrack(trackList[0], trackList, {
        type: "playlist",
        id: playlist.id,
        name: playlist.name,
      });
    }
  };

  const handleEdit = () => {
    setEditForm({
      name: playlist.name,
      description: playlist.description || "",
      isPublic: playlist.isPublic,
    });
    setIsEditDialogOpen(true);
  };

  const handleUpdate = async () => {
    try {
      await updatePlaylistMutation.mutateAsync({
        id: playlistId,
        data: editForm,
      });
      setIsEditDialogOpen(false);
    } catch (error) {
      console.error("Error updating playlist:", error);
    }
  };

  const handleDelete = async () => {
    try {
      await deletePlaylistMutation.mutateAsync(playlistId);
      window.location.href = "/playlists";
    } catch (error) {
      console.error("Error deleting playlist:", error);
    }
  };

  const handleRemoveTrack = async (trackId: string) => {
    try {
      await removeTrackMutation.mutateAsync({
        playlistId,
        trackId,
      });
    } catch (error) {
      console.error("Error removing track:", error);
    }
  };

  const handleCoverUpload = async (file: File) => {
    if (!isOwner) {
      alert("Only the playlist owner can change the cover image");
      return;
    }

    setIsUploadingCover(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("type", "playlists");
      formData.append("entityId", playlistId);

      const response = await fetch("/api/upload/image", {
        method: "POST",
        body: formData,
      });

      if (response.ok) {
        const result = await response.json();

        // Update playlist with new cover
        const updateResponse = await fetch(
          `/api/playlists/${playlistId}/cover`,
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ coverImageUrl: result.url }),
          },
        );

        if (updateResponse.ok) {
          window.location.reload(); // Refresh to show new cover
        } else {
          alert("Failed to update playlist cover");
        }
      } else {
        const error = await response.json();
        alert(`Upload failed: ${error.message}`);
      }
    } catch (error) {
      console.error("Cover upload error:", error);
      alert("Failed to upload cover image");
    } finally {
      setIsUploadingCover(false);
    }
  };

  const handleCoverClick = () => {
    if (isOwner && fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        alert("File size must be less than 5MB");
        return;
      }

      if (!file.type.startsWith("image/")) {
        alert("Please select an image file");
        return;
      }

      handleCoverUpload(file);
    }
  };

  const trackList = playlist.tracks?.map((pt) => pt.track) ?? [];
  const isPlaylistCurrent =
    !!currentTrack && trackList.some((t) => t.id === currentTrack.id);

  const handleShuffle = () => {
    if (trackList.length === 0) return;
    if (!isShuffle) toggleShuffle();
    const order = shuffled(trackList, currentTrack?.id);
    playTrack(order[0], order, {
      type: "playlist",
      id: playlist.id,
      name: playlist.name,
    });
  };

  const ownerMenu = (
    <DropdownMenuContent
      align="end"
      className="w-56 rounded-2xl bg-neutral-900 border-white/5 p-2 shadow-2xl"
    >
      <DropdownMenuItem
        onClick={handleEdit}
        className="rounded-xl font-bold py-3"
      >
        <Edit className="h-4 w-4 mr-3" />
        Edit Details
      </DropdownMenuItem>
      <DropdownMenuItem
        onClick={handleCoverClick}
        disabled={isUploadingCover}
        className="rounded-xl font-bold py-3"
      >
        <ImageUp className="h-4 w-4 mr-3" />
        {isUploadingCover ? "Uploading cover…" : "Change Cover"}
      </DropdownMenuItem>
      <DropdownMenuItem
        onClick={() => setIsDeleteDialogOpen(true)}
        className="rounded-xl font-bold py-3 text-destructive"
      >
        <Trash2 className="h-4 w-4 mr-3" />
        Delete Playlist
      </DropdownMenuItem>
    </DropdownMenuContent>
  );

  return (
    <ArtPage
      artwork={artwork}
      menu={{ kind: "playlist", id: playlist.id }}
      className="relative flex flex-col space-y-6"
    >
      <ArtHero
        title={playlist.name}
        artwork={artwork}
        tags={["Playlist", !playlist.isPublic && "Private"]}
        subtitle={playlist.description}
        meta={[
          playlist.owner.displayName || playlist.owner.username,
          `${playlist._count.tracks} ${playlist._count.tracks === 1 ? "track" : "tracks"}`,
          formatDuration(totalDuration),
        ]}
        isPlaying={isPlaylistCurrent && isPlaying}
        canPlay={trackList.length > 0}
        onPlay={isPlaylistCurrent ? togglePlayPause : handlePlayAll}
        onShuffle={handleShuffle}
        actions={
          <>
            <ShareMenu
              title={playlist.name}
              url={`/playlists/${playlist.id}`}
              id={playlist.id}
              type="playlist"
              trigger={
                <GlassButton aria-label="Share">
                  <Share />
                </GlassButton>
              }
            />
            {isOwner && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <GlassButton aria-label="Edit playlist">
                    <Edit />
                  </GlassButton>
                </DropdownMenuTrigger>
                {ownerMenu}
              </DropdownMenu>
            )}
          </>
        }
      />

      {/* Opened from the owner's menu */}
      {isOwner && (
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileSelect}
          className="hidden"
        />
      )}

      <div className="lg:py-4">
        <div className="space-y-6">
          <div className="space-y-1">
            {playlist.tracks && playlist.tracks.length > 0 ? (
              playlist.tracks.map((playlistTrack, index) => (
                <div
                  key={playlistTrack.id}
                  className="flex items-center group/item hover:bg-white/5 rounded-2xl transition-colors pr-2"
                >
                  <div className="w-10 text-center text-xs font-bold text-muted-foreground group-hover/item:text-foreground shrink-0">
                    {index + 1}
                  </div>
                  <div className="flex-1 overflow-hidden">
                    <TrackListItem
                      track={playlistTrack.track}
                      isCurrentTrack={isCurrentTrack(playlistTrack.track.id)}
                      isPlaying={
                        isCurrentTrack(playlistTrack.track.id) && isPlaying
                      }
                      onPlay={() => {
                        const trackList =
                          playlist.tracks?.map((pt) => pt.track) || [];
                        playTrack(playlistTrack.track, trackList, {
                          type: "playlist",
                          id: playlist.id,
                          name: playlist.name,
                        });
                      }}
                      showAddButton={false}
                      className="bg-transparent hover:bg-transparent border-none py-4"
                    />
                  </div>
                  {isOwner && (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleRemoveTrack(playlistTrack.track.id)}
                      aria-label={`Remove ${playlistTrack.track.title} from this playlist`}
                      className="opacity-0 group-hover/item:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-60 w-10 h-10 rounded-full hover:bg-destructive/10 hover:text-destructive transition-all"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              ))
            ) : (
              <EmptyState
                icon={<Music />}
                title="This playlist is empty"
                description={
                  isOwner
                    ? "Add some tracks to get started!"
                    : "No tracks have been added yet."
                }
              />
            )}
          </div>
        </div>
      </div>

      {/* Edit Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Playlist</DialogTitle>
            <DialogDescription>
              Make changes to your playlist information.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="name">Name</Label>
              <Input
                id="name"
                value={editForm.name}
                onChange={(e) =>
                  setEditForm({ ...editForm, name: e.target.value })
                }
                placeholder="Playlist name"
              />
            </div>
            <div>
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                value={editForm.description}
                onChange={(e) =>
                  setEditForm({ ...editForm, description: e.target.value })
                }
                placeholder="Describe your playlist..."
              />
            </div>
            <div className="flex items-center space-x-2">
              <Checkbox
                id="public"
                checked={editForm.isPublic}
                onCheckedChange={(checked) =>
                  setEditForm({ ...editForm, isPublic: !!checked })
                }
              />
              <Label htmlFor="public">Make playlist public</Label>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsEditDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              onClick={handleUpdate}
              disabled={updatePlaylistMutation.isPending}
            >
              {updatePlaylistMutation.isPending ? "Saving..." : "Save Changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Dialog */}
      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Playlist</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete "{playlist.name}"? This action
              cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsDeleteDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={deletePlaylistMutation.isPending}
            >
              {deletePlaylistMutation.isPending
                ? "Deleting..."
                : "Delete Playlist"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ArtPage>
  );
}
