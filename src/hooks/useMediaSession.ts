"use client"

import { useEffect, useRef } from 'react'
import { creditsText } from '@/components/shared/artist-credits'
import { artworkUrl } from '@/lib/image-url'
import type { Track } from '@/types/track'

interface UseMediaSessionProps {
  currentTrack: Track | null
  isPlaying: boolean
  currentTime: number
  duration: number
  onPlay: () => void
  onPause: () => void
  onNextTrack: () => void
  onPreviousTrack: () => void
  onSeekTo: (time: number) => void
  onStop: () => void
}

/** What the system's skip buttons jump by when they don't say. */
const SKIP_SECONDS = 10

/**
 * The song on the lock screen, in the notification, on headphones, watches and
 * keyboards, and their buttons back to the player.
 */
export function useMediaSession(props: UseMediaSessionProps) {
  const { currentTrack, isPlaying, currentTime, duration } = props

  // The buttons always reach the latest state without being set up again.
  const latest = useRef(props)
  latest.current = props

  // Update document title with current track info
  useEffect(() => {
    if (currentTrack) {
      const artist = creditsText(currentTrack) || currentTrack.artist.name
      const title = `${currentTrack.title} • ${artist} • Musicy`
      document.title = isPlaying ? `▶️ ${title}` : `⏸️ ${title}`
    } else {
      document.title = 'Musicy - Lossless Music Streaming'
    }

    return () => {
      document.title = 'Musicy - Lossless Music Streaming'
    }
  }, [currentTrack, isPlaying])

  useEffect(() => {
    if (!('mediaSession' in navigator)) return
    if (!currentTrack) {
      navigator.mediaSession.metadata = null
      return
    }
    // Size and format are left out: covers vary, and a wrong claim makes some
    // systems pick no picture at all.
    const cover = artworkUrl(
      currentTrack.coverImageUrl || currentTrack.album?.coverImageUrl,
      640,
    )
    navigator.mediaSession.metadata = new MediaMetadata({
      title: currentTrack.title,
      artist: creditsText(currentTrack) || currentTrack.artist.name,
      album: currentTrack.album?.title ?? currentTrack.podcast?.title ?? '',
      artwork: cover ? [{ src: new URL(cover, window.location.origin).href }] : [],
    })
  }, [currentTrack])

  useEffect(() => {
    if (!('mediaSession' in navigator)) return
    navigator.mediaSession.playbackState = !currentTrack
      ? 'none'
      : isPlaying
        ? 'playing'
        : 'paused'
  }, [currentTrack, isPlaying])

  // The system counts along by itself, so it only needs to hear when the
  // position is not where it would expect: a seek, a pause, another song.
  const reported = useRef<{ key: string; position: number; at: number } | null>(null)
  useEffect(() => {
    if (!('mediaSession' in navigator) || !currentTrack) return
    if (!Number.isFinite(duration) || duration <= 0) return
    // While a new track loads, currentTime can still hold the previous track's
    // position, and the browser throws if it is past the end.
    const position = Number.isFinite(currentTime)
      ? Math.min(Math.max(currentTime, 0), duration)
      : 0
    const key = `${currentTrack.id}:${duration}:${isPlaying}`
    const last = reported.current
    const now = performance.now()
    if (last?.key === key) {
      const expected = last.position + (isPlaying ? (now - last.at) / 1000 : 0)
      if (Math.abs(expected - position) < 1.5) return
    }
    reported.current = { key, position, at: now }
    try {
      navigator.mediaSession.setPositionState({ duration, playbackRate: 1, position })
    } catch {
      // Some browsers reject transient states; the next update fixes it.
    }
  }, [currentTrack, isPlaying, currentTime, duration])

  useEffect(() => {
    if (!('mediaSession' in navigator)) return
    const skip = (seconds: number) => {
      const { currentTime, duration, onSeekTo } = latest.current
      const end = duration > 0 ? duration : Number.POSITIVE_INFINITY
      onSeekTo(Math.min(end, Math.max(0, currentTime + seconds)))
    }
    const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
      ['play', () => latest.current.onPlay()],
      ['pause', () => latest.current.onPause()],
      ['stop', () => latest.current.onStop()],
      ['nexttrack', () => latest.current.onNextTrack()],
      ['previoustrack', () => latest.current.onPreviousTrack()],
      ['seekto', ({ seekTime }) => seekTime !== undefined && latest.current.onSeekTo(seekTime)],
    ]
    // iPhones show skip buttons *instead of* previous/next once these are set,
    // which is right for an episode and wrong for a song.
    if (currentTrack?.podcast) {
      handlers.push(
        ['seekbackward', ({ seekOffset }) => skip(-(seekOffset ?? SKIP_SECONDS))],
        ['seekforward', ({ seekOffset }) => skip(seekOffset ?? SKIP_SECONDS)],
      )
    }
    const set = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try {
        navigator.mediaSession.setActionHandler(action, handler)
      } catch {
        // This browser doesn't know the action; the others still work.
      }
    }
    for (const [action, handler] of handlers) set(action, handler)
    return () => {
      for (const [action] of handlers) set(action, null)
    }
  }, [currentTrack?.podcast])
}
