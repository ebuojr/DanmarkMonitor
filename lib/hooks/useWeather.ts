import useSWR from 'swr'
import type { WeatherResponse } from '@/lib/types/weather'
import { fetcher } from './fetcher'

export function useWeather() {
  return useSWR<WeatherResponse>('/api/weather', fetcher, {
    refreshInterval: 120_000,
    revalidateOnFocus: true,
    focusThrottleInterval: 10_000,
    dedupingInterval: 10_000,
  })
}
