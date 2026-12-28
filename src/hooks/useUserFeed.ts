import { useQuery } from "@tanstack/react-query"
import type { ArtistCredit } from "@/lib/artist-credits"
import type { Track } from "@/types/track"

export interface FeedAlbum {
  id: string
  title: string
  coverImageUrl?: string
  releaseDate?: string
  albumType: "ALBUM" | "EP" | "SINGLE" | "COMPILATION" | "MIXTAPE"
  genre?: string
  credits?: ArtistCredit[]
  artist: {
    id: string
    name: string
    verified: boolean
    imageUrl?: string
  }
  _count: {
    tracks: number
  }
}

export interface FeedArtist {
  id: string
  name: string
  imageUrl?: string
  verified: boolean
  _count: {
    tracks: number
    albums: number
  }
}

export type RecentlyPlayedItem =
  | {
      type: "album"
      album: {
        id: string
        title: string
        coverImageUrl?: string | null
        albumType: string
        artist: { id: string; name: string; verified: boolean; imageUrl?: string | null }
      }
      /** The last track played from this album, to resume at. */
      lastTrackId: string
    }
  | { type: "track"; track: Track }

interface FeedResponse {
  followedAlbums: FeedAlbum[]
  newReleases?: FeedAlbum[]
  recommendedTracks: Track[]
  discoverAlbums: FeedAlbum[]
  likedGenres: string[]
  followedArtistCount: number
  recentlyPlayed: Track[]
  /** Newer API: album plays grouped into one album entry. */
  recentlyPlayedItems?: RecentlyPlayedItem[]
  topArtists: FeedArtist[]
  recommendedArtists: FeedArtist[]
}

export function useUserFeed() {
  return useQuery<FeedResponse>({
    queryKey: ["user-feed"],
    queryFn: async () => {
      const response = await fetch("/api/user/feed")
      if (!response.ok) {
        throw new Error("Failed to fetch feed")
      }
      return response.json()
    },
  })
}
