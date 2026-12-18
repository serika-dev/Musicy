"use client"

import { useEffect, useState, useRef } from "react"
import { useParams } from "next/navigation"
import { useArtist } from "@/hooks/useArtists"
import { useAlbum, useTrack } from "@/hooks/useAlbums"
import { usePlaylist } from "@/hooks/usePlaylist"
import { Play, Pause, Music, ExternalLink } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { formatDuration } from "@/lib/utils"

/**
 * iFrame API (public/embed/iframe-api/v1.js): report to the embedding page.
 * Only playback state is shared, so any parent origin may receive it.
 */
function postToParent(type: string, data?: Record<string, unknown>) {
  if (typeof window === 'undefined' || window.parent === window) return
  window.parent.postMessage({ source: 'musicy-embed', type, data }, '*')
}

export default function EmbedPage() {
  const params = useParams()
  const rawType = params.type as string
  const id = params.id as string
  const type = rawType.endsWith('s') ? rawType : `${rawType}s`

  // We need to fetch data based on type
  const [isPlaying, setIsPlaying] = useState(false)
  const [progress, setProgress] = useState(0)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [duration, setDuration] = useState(0)
  const [currentTime, setCurrentTime] = useState(0)

  // Logic to handle different entity types
  const trackQuery = useTrack(type === 'tracks' ? id : '')
  const playlistQuery = usePlaylist(type === 'playlists' ? id : '')
  const artistQuery = useArtist(type === 'artists' ? id : '')
  const albumQuery = useAlbum(type === 'albums' ? id : '')

  const data = type === 'tracks' ? trackQuery.data : 
               type === 'playlists' ? playlistQuery.data :
               type === 'artists' ? artistQuery.data :
               type === 'albums' ? albumQuery.data : null

  const isLoading = trackQuery.isLoading || playlistQuery.isLoading || artistQuery.isLoading || albumQuery.isLoading

  // Get the effective track to play — artists don't carry a tracks array
  const trackToPlay = type === 'tracks' ? data : 
                    data ? ((data as any).tracks?.[0]?.track || (data as any).tracks?.[0] || null) : null

  useEffect(() => {
    if (trackToPlay?.duration && (duration === 0 || isNaN(duration))) {
      setDuration(trackToPlay.duration)
    }
  }, [trackToPlay, duration])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return

    const handleTimeUpdate = () => {
      setCurrentTime(audio.currentTime)
      // Use trackToPlay.duration as fallback if audio.duration is Infinity or NaN (common for FLAC streams)
      const validDuration = (audio.duration && isFinite(audio.duration)) ? audio.duration : trackToPlay?.duration
      if (validDuration) {
        setProgress((audio.currentTime / validDuration) * 100)
      }
    }

    const handleLoadedMetadata = () => {
      if (audio.duration && isFinite(audio.duration)) {
        setDuration(audio.duration)
      } else if (trackToPlay?.duration) {
        setDuration(trackToPlay.duration)
      }
    }

    const handleEnded = () => {
      setIsPlaying(false)
      setProgress(0)
      setCurrentTime(0)
    }

    const handleDurationChange = () => {
      if (audio.duration && isFinite(audio.duration)) {
        setDuration(audio.duration)
      }
    }

    const handlePlayPause = () => {
      setIsPlaying(!audio.paused)
    }

    audio.addEventListener('timeupdate', handleTimeUpdate)
    audio.addEventListener('loadedmetadata', handleLoadedMetadata)
    audio.addEventListener('durationchange', handleDurationChange)
    audio.addEventListener('progress', handleDurationChange)
    audio.addEventListener('ended', handleEnded)
    audio.addEventListener('play', handlePlayPause)
    audio.addEventListener('pause', handlePlayPause)

    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate)
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata)
      audio.removeEventListener('durationchange', handleDurationChange)
      audio.removeEventListener('progress', handleDurationChange)
      audio.removeEventListener('ended', handleEnded)
      audio.removeEventListener('play', handlePlayPause)
      audio.removeEventListener('pause', handlePlayPause)
    }
  }, [data])

  // Accept play / pause / toggle / seek from the embedding page. Only playback
  // is exposed, so any parent origin may drive it.
  useEffect(() => {
    if (window.parent === window) return
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window.parent) return
      const msg = event.data as { source?: string; command?: string; value?: unknown; action?: string } | null
      if (!msg) return
      // v1 protocol, plus the legacy { action: 'PLAY' | 'PAUSE' | 'TOGGLE_PLAY' } shape
      const command =
        msg.source === 'musicy-iframe-api'
          ? msg.command
          : msg.action === 'PLAY' ? 'play' : msg.action === 'PAUSE' ? 'pause' : msg.action === 'TOGGLE_PLAY' ? 'toggle' : undefined
      if (command === 'play') setIsPlaying(true)
      else if (command === 'pause') setIsPlaying(false)
      else if (command === 'toggle') setIsPlaying((p) => !p)
      else if (command === 'seek' && audioRef.current) {
        const t = Number(msg.value)
        if (Number.isFinite(t)) audioRef.current.currentTime = Math.max(0, t)
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  const hasData = !!data
  useEffect(() => {
    if (hasData) postToParent('ready', { type, id })
  }, [hasData, type, id])

  // Playback reports: on play/pause, and about four times a second while playing.
  const lastReport = useRef(0)
  const trackId = trackToPlay?.id ?? null
  useEffect(() => {
    const now = Date.now()
    if (isPlaying && now - lastReport.current < 250) return
    lastReport.current = now
    postToParent('playback_update', { isPaused: !isPlaying, position: currentTime, duration, trackId })
  }, [isPlaying, currentTime, duration, trackId])

  useEffect(() => {
    if (!audioRef.current) return
    if (isPlaying) {
      audioRef.current.play().catch(console.error)
    } else {
      audioRef.current.pause()
    }
  }, [isPlaying])

  if (isLoading) return <div className="flex items-center justify-center h-screen bg-neutral-900 text-white">Loading...</div>
  if (!data) return <div className="flex items-center justify-center h-screen bg-neutral-900 text-white">Not Found</div>

  const title = (data as any).title || (data as any).name
  const subtitle = (data as any).artist?.name || (data as any).owner?.username || "Musicy"
  const coverImage = (data as any).coverImageUrl || (data as any).imageUrl || (data as any).album?.coverImageUrl

  return (
    <div className="flex items-center h-screen bg-neutral-900 text-white p-4 overflow-hidden select-none">
      {/* Stream endpoint, not filePath: the raw path is hidden from signed-out
          visitors (most people viewing an embed on another site), while the
          stream route serves public tracks to guests. */}
      <audio
        ref={audioRef}
        preload="none"
        src={trackToPlay?.id ? `/api/tracks/${trackToPlay.id}/stream?quality=high` : undefined}
      />
      
      <div className="relative w-[7.5rem] h-[7.5rem] shrink-0 rounded-lg overflow-hidden shadow-2xl mr-4 group">
        {coverImage ? (
          <img src={coverImage} alt={title} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full bg-neutral-800 flex items-center justify-center">
            <Music className="w-12 h-12 text-primary/40" />
          </div>
        )}
        <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
           <Button 
             variant="ghost" 
             size="icon" 
             className="w-12 h-12 rounded-full bg-primary text-white hover:scale-105 transition-transform shadow-xl"
             onClick={() => setIsPlaying(!isPlaying)}
            >
             {isPlaying ? <Pause className="w-6 h-6 fill-current" /> : <Play className="w-6 h-6 fill-current ml-1" />}
           </Button>
        </div>
      </div>

      <div className="flex-1 min-w-0 pr-4">
        <div className="text-[0.625rem] font-black uppercase tracking-[0.2em] text-primary/80 mb-1">Musicy</div>
        <h2 className="text-lg font-black truncate pr-4 leading-tight mb-0.5">{title}</h2>
        <p className="text-white/50 text-xs truncate font-bold mb-4">{subtitle}</p>
        
        <div className="space-y-2">
          <div className="relative">
            <Progress value={progress} className="h-1 bg-white/10" />
            <input 
              type="range"
              min="0"
              max="100"
              value={progress || 0}
              onChange={(e) => {
                const val = parseFloat(e.target.value)
                setProgress(val)
                if (audioRef.current) {
                  const targetDuration = audioRef.current.duration || duration
                  if (targetDuration && !isNaN(targetDuration)) {
                    audioRef.current.currentTime = (val / 100) * targetDuration
                  }
                }
              }}
              className="absolute inset-0 w-full h-1 opacity-0 cursor-pointer"
            />
          </div>
          <div className="flex justify-between text-[0.625rem] font-black text-white/30 font-mono tracking-tighter">
             <span>{formatDuration(currentTime)}</span>
             <span>{formatDuration(duration)}</span>
          </div>
        </div>
      </div>

      <div className="shrink-0 flex flex-col items-center justify-center">
         <a 
           href={`/${type}/${id}`} 
           target="_blank" 
           rel="noopener noreferrer"
           className="w-10 h-10 rounded-full border border-white/10 flex items-center justify-center hover:bg-white/5 hover:border-white/20 transition-all group/link"
           title="Open in Musicy"
         >
           <ExternalLink className="w-4 h-4 text-white/40 group-hover/link:text-white transition-colors" />
         </a>
      </div>
    </div>
  )
}
