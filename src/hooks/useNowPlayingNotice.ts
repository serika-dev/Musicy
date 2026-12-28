"use client";

import { useEffect, useRef } from "react";
import { getTrackArtwork } from "@/components/player/player-utils";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { useSettings } from "@/hooks/useSettings";
import { artworkUrl } from "@/lib/image-url";

/** Says which song just started, when Musicy is in the background. */
export function useNowPlayingNotice() {
  const { currentTrack, isPlaying } = useMusicPlayer();
  const { settings } = useSettings();
  const wanted = settings.showNowPlayingNotifications;
  const last = useRef<string | null>(null);

  useEffect(() => {
    if (!currentTrack || !isPlaying || last.current === currentTrack.id) return;
    last.current = currentTrack.id;
    if (
      !wanted ||
      !document.hidden ||
      !("Notification" in window) ||
      Notification.permission !== "granted"
    )
      return;
    try {
      const notice = new Notification(currentTrack.title, {
        body: currentTrack.artist.name,
        icon: artworkUrl(getTrackArtwork(currentTrack), 256),
        tag: "musicy-now-playing",
        silent: true,
      });
      notice.onclick = () => {
        window.focus();
        notice.close();
      };
    } catch {
      // Phones only allow these from a service worker; the lock screen's own
      // controls already show the song there.
    }
  }, [currentTrack, isPlaying, wanted]);
}
