"use client";

import { CircleCheck, CirclePlus } from "lucide-react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAlbumSaved, useToggleSaveAlbum } from "@/hooks/useSavedAlbums";
import { cn } from "@/lib/utils";

interface SaveAlbumButtonProps {
  albumId: string;
  className?: string;
}

/** Spotify-style ⊕ / ✓ that adds an album to (or removes it from) Your Library. */
export function SaveAlbumButton({ albumId, className }: SaveAlbumButtonProps) {
  const { data: session } = useSession();
  const { data } = useAlbumSaved(albumId, !!session);
  const toggle = useToggleSaveAlbum(albumId);
  const saved = data?.saved ?? false;

  const onClick = () => {
    if (!session) {
      toast.error("Log in to save albums to Your Library");
      return;
    }
    toggle.mutate(!saved, {
      onSuccess: (r) =>
        toast.success(
          r.saved ? "Added to Your Library" : "Removed from Your Library",
        ),
      onError: () => toast.error("Couldn't update Your Library"),
    });
  };

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={onClick}
      disabled={toggle.isPending}
      aria-pressed={saved}
      aria-label={saved ? "Remove from Your Library" : "Save to Your Library"}
      title={saved ? "Remove from Your Library" : "Save to Your Library"}
      className={cn(
        "h-10 w-10 hover:bg-transparent hover:scale-105",
        saved
          ? "text-primary hover:text-primary"
          : "text-muted-foreground hover:text-foreground",
        className,
      )}
    >
      {saved ? (
        <CircleCheck className="!size-7 fill-primary text-background" />
      ) : (
        <CirclePlus className="!size-7" />
      )}
    </Button>
  );
}
