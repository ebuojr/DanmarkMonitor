import { useEffect, useMemo, useState } from 'react'
import useSWR from 'swr'
import { CITIES, currentHour, hasFreshWarnings, nearestObservation, type ForecastResponse } from '@/lib/forecast'
import { useWeather } from './useWeather'
import { fetcher } from './fetcher'

export function useCityWeather() {
  const weather = useWeather()
  const forecasts = useSWR<ForecastResponse>('/api/forecast', fetcher, {
    refreshInterval: 30 * 60_000,
    dedupingInterval: 20 * 60_000,
    revalidateOnFocus: true,
  })
  const [now, setNow] = useState(0)
  const [online, setOnline] = useState(true)
  useEffect(() => {
    function refresh() {
      setNow(Date.now())
      setOnline(navigator.onLine)
    }
    queueMicrotask(refresh)
    const timer = setInterval(refresh, 30_000)
    window.addEventListener('online', refresh)
    window.addEventListener('offline', refresh)
    window.addEventListener('pageshow', refresh)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener('online', refresh)
      window.removeEventListener('offline', refresh)
      window.removeEventListener('pageshow', refresh)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  const conditions = useMemo(() => CITIES.map(city => {
    const forecast = forecasts.data?.data.find(f => f.city === city.name && now - Date.parse(f.issued) < 6 * 3_600_000)
    const current = currentHour(forecast, now)
    const observation = nearestObservation(city, weather.data?.data?.stations ?? [])
    const time = observation?.observedAt ?? weather.data?.data?.updatedAt
    const stale = Boolean(weather.error || weather.data?.stale ||
      !time || now - Date.parse(time) > 40 * 60_000)
    const station = stale ? undefined : observation
    return {
      city, station, forecast, current,
      temperature: station?.temperature ?? current?.temperature,
      wind: station?.windSpeed ?? current?.wind,
      upcoming: forecast?.hours.filter(hour => Date.parse(hour.time) > now) ?? [],
    }
  }), [forecasts.data, now, weather.data, weather.error])
  return {
    conditions,
    weather,
    online,
    warningsCurrent: !weather.error && hasFreshWarnings(weather.data, now, online),
    loading: weather.isLoading || forecasts.isLoading,
  }
}

export type CityWeather = ReturnType<typeof useCityWeather>['conditions'][number]
