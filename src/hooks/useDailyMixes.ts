import { useQuery } from '@tanstack/react-query'
import type { Track } from '@/types/track'

export interface DailyMix {
  id: string
  name: string
  description: string
  coverImageUrl?: string | null
  tracks: Track[]
}

export function useDailyMixes() {
  return useQuery<DailyMix[]>({
    queryKey: ['dailyMixes'],
    queryFn: async (): Promise<DailyMix[]> => {
      const response = await fetch('/api/daily-mixes')
      if (!response.ok) {
        throw new Error('Failed to fetch daily mixes')
      }
      return response.json()
    },
    staleTime: 1000 * 60 * 30, // 30 minutes
    gcTime: 1000 * 60 * 60, // 1 hour
  })
}
