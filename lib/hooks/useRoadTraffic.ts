import useSWR from 'swr'
import type { RoadFeature } from '@/lib/types/roadtraffic'
import { fetcher } from './fetcher'

interface RoadTrafficResponse {
  data: { features: RoadFeature[]; partial?: boolean; unavailableCategories?: string[] } | null
  updatedAt: string
}

export function useRoadTraffic() {
  return useSWR<RoadTrafficResponse>('/api/roadtraffic', fetcher, { refreshInterval: 60_000, dedupingInterval: 50_000, revalidateOnFocus: true })
}
