import useSWR from 'swr'
import type { AirportBoardResponse, AirportCode } from '@/lib/types/flights'
import { fetcher } from './fetcher'

export function useAirportBoard(code: AirportCode, direction: 'A' | 'D', enabled = true) {
  return useSWR<AirportBoardResponse>(enabled ? `/api/airport?code=${code}&direction=${direction}` : null, fetcher, {
    refreshInterval: 120_000,
    dedupingInterval: 15_000,
    revalidateOnFocus: true,
  })
}
