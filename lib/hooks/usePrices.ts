import useSWR from 'swr'
import type { PriceResponse } from '@/lib/types/prices'
import { fetcher } from './fetcher'

// Keep a stable interval so a render at the quarter doesn't reset SWR's timer.
// Aim one second past the boundary so the server returns the new quarter.
const nextQuarter = () => 900_000 - ((Date.now() - 1_000) % 900_000)

export function usePrices() {
  return useSWR<PriceResponse>('/api/prices', fetcher, {
    refreshInterval: nextQuarter,
    revalidateOnFocus: true,
    dedupingInterval: 750,
  })
}
