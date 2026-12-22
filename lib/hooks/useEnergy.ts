import useSWR from 'swr'
import type { EnergyResponse } from '@/lib/types/energy'
import { fetcher } from './fetcher'

export function useEnergy() {
  return useSWR<EnergyResponse>('/api/energy', fetcher, {
    refreshInterval: 60_000,
    revalidateOnFocus: true,
    dedupingInterval: 55_000,
  })
}
