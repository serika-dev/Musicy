import { useQuery } from '@tanstack/react-query'

interface Stats {
  tracks: number
  playlists: number
  artists: number
  albums: number
}

interface Track {
  id: string
  title: string
  duration: number
  filePath: string
  format: string
  genre?: string
  artist: {
    id: string
    name: string
    verified: boolean
  }
  album?: {
    id: string
    title: string
    coverImageUrl?: string
  }
}

export type Release =
  | {
      type: 'album'
      id: string
      title: string
      coverImageUrl: string | null
      albumType: 'ALBUM' | 'EP' | 'SINGLE' | 'COMPILATION' | 'MIXTAPE'
      artist: { id: string; name: string }
      trackCount: number
    }
  | { type: 'track'; track: Track }

interface StatsResponse {
  stats: Stats
  recentTracks: Track[]
  /** Newest tracks folded into one entry per album. */
  recentReleases?: Release[]
}

export function useStats() {
  return useQuery<StatsResponse>({
    queryKey: ['stats'],
    queryFn: async (): Promise<StatsResponse> => {
      const response = await fetch('/api/stats')
      if (!response.ok) {
        throw new Error('Failed to fetch stats')
      }
      return response.json()
    },
  })
}
