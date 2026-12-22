import { useEffect, useMemo, useState } from 'react'
import useSWR from 'swr'
import { replayMoment, shipAt, type Ship, type ShipHour } from '@/lib/ships'
import { fetchLiveShips, type LiveShips } from '@/lib/ships-live'
import { fetcher } from './fetcher'

const LAPSE = 10 * 60_000
const EVERY = 60_000

type Traffic = { kind: 'live'; live: LiveShips } | { kind: 'recording'; day: ShipHour } | { kind: 'none' }
let latest: LiveShips | undefined

/**
 * One answer for the map, its notice, the list and the search, so they can
 * never disagree about what is live. It does not throw: SWR would stop its
 * regular polling after an error, and the live source must be tried again.
 */
async function fetchTraffic(): Promise<Traffic> {
  try {
    latest = await fetchLiveShips()
  } catch {
    if (!latest || Date.now() - latest.fetchedAt >= LAPSE) {
      // Numbered below zero, apart from the MMSI numbers of live ships.
      return fetcher<ShipHour>('/api/ships?hour=' + new Date().getUTCHours())
        .then(day => ({ kind: 'recording' as const, day: { ...day, ships: day.ships.map(s => ({ ...s, id: -1 - s.id })) } }))
        .catch(() => ({ kind: 'none' as const }))
    }
  }
  return { kind: 'live', live: latest }
}

/** Live ships, or a recorded day at the present time while the live source is down. */
export function useShips(active = true, step = 5000) {
  const [now, setNow] = useState(0)
  useEffect(() => {
    if (!active) return
    const update = () => setNow(Date.now())
    queueMicrotask(update)
    const timer = setInterval(update, step)
    return () => clearInterval(timer)
  }, [active, step])

  const { data } = useSWR(active ? 'live-ships' : null, fetchTraffic, {
    refreshInterval: EVERY, dedupingInterval: 45_000,
  })
  // SWR stops asking while the device is offline. Do not keep old ships as live.
  const lapsed = data?.kind === 'live' && now - data.live.fetchedAt > LAPSE + EVERY
  const current = data?.kind === 'live' && !lapsed ? data.live : undefined
  const day = data?.kind === 'recording' ? data.day : undefined
  const second = day ? Math.floor(now / 1000) % 86400 : 0
  const ships = useMemo(() => current?.ships ??
    (day?.ships ?? []).map(track => shipAt(track, second)).filter((ship): ship is Ship => !!ship),
  [current, day, second])
  return {
    ships, second,
    live: !!current,
    updatedAt: current?.fetchedAt, credits: current?.credits,
    tracks: day?.ships,
    /** Set only while the map shows a recording. */
    moment: day ? replayMoment(day.date, now) : undefined,
    error: data?.kind === 'none' || lapsed,
    loading: !data,
  }
}
