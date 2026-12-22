import useSWR from 'swr'
import type { StocksResponse } from '@/lib/types/stocks'
import { fetcher } from './fetcher'

export function useStocks() {
  return useSWR<{ data: StocksResponse | null; error?: string }>('/api/stocks', fetcher, {
    refreshInterval: 120_000,
    revalidateOnFocus: true,
    dedupingInterval: 110_000,
  })
}
