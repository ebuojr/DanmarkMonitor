import { useEffect, useMemo, useState } from 'react'
import { currentFlights } from '@/lib/flightNavigation'
import { useFlights } from './useFlights'

// Share SWR's snapshot between the map and its lists. Until the first clock
// check, a newly enabled layer is loading, even if another view warmed SWR.
export function useFlightTracking(enabled = true) {
  const flights = useFlights(enabled)
  const [checked, setChecked] = useState<number | null>(null)
  useEffect(() => {
    if (!enabled) {
      queueMicrotask(() => setChecked(null))
      return
    }
    const refresh = () => setChecked(navigator.onLine ? Date.now() : 0)
    queueMicrotask(refresh)
    const timer = setInterval(refresh, 5_000)
    window.addEventListener('online', refresh)
    window.addEventListener('offline', refresh)
    window.addEventListener('pageshow', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener('online', refresh)
      window.removeEventListener('offline', refresh)
      window.removeEventListener('pageshow', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [enabled, flights.data])
  const now = checked ?? 0
  const data = flights.data?.data
  const live = useMemo(() => enabled && !flights.error ? currentFlights(data, now) : null,
    [enabled, now, data, flights.error])
  const loading = enabled && (flights.isLoading || checked == null)
  return { live, now, loading, error: enabled && !loading && !live }
}
