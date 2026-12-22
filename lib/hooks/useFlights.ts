import useSWR from 'swr'
import type { FlightsResponse } from '@/lib/types/flights'
import { fetcher } from './fetcher'

export function useFlights(enabled = true) {
  return useSWR<FlightsResponse>(enabled ? '/api/flights' : null, fetcher, {
    refreshInterval: 15_000,
    dedupingInterval: 12_000,
    revalidateOnFocus: true,
  })
}
