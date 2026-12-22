import useSWR from 'swr'
import type { NewsResponse } from '@/lib/types/news'
import { fetcher } from './fetcher'

export function useNews() {
  return useSWR<NewsResponse>('/api/news', fetcher, {
    refreshInterval: 3 * 60 * 1000,
    revalidateOnFocus: true,
    dedupingInterval: 150_000,
  })
}
