import type { Aircraft, FlightRoute } from '@/lib/types/flights'
import { lookupRoutes } from '@/lib/api/adsbdb'
import { cacheFeed } from '@/lib/api/feed-cache'
import { distanceToSegmentKm } from '@/lib/geo'

// The provider rejects radii above 250 nautical miles (HTTP 403).
const ADSB_URL = 'https://api.adsb.lol/v2/lat/56.3/lon/10.5/dist/250'

// Positions older than this (adsb.lol `seen_pos`/`seen`, seconds) are
// dropped — a plane that landed or left coverage otherwise lingers at its
// last-known coordinate for the rest of the feed window.
const MAX_POS_AGE_S = 60
// Enough to resolve nearly all aircraft in view at once. A new server instance
// starts without its memory cache, and quiet periods mean few later polls.
const MAX_NEW_LOOKUPS_PER_POLL = 72
// A plane further than this from its route's origin→destination great circle
// is flying a different leg than the typical route (e.g. a repositioned
// callsign) — flagged so the UI can warn instead of presenting stale data
// as fact. En-route weather/ATC deviations stay well under this.
const ROUTE_MISMATCH_KM = 150

function routeMismatch(a: { lat: number; lon: number }, route: FlightRoute): boolean | undefined {
  const { origin, destination } = route
  const coords = [origin.lat, origin.lon, destination.lat, destination.lon]
  // adsbdb airport coords are community data — don't compute on junk.
  if (!coords.every(Number.isFinite)) return undefined
  return distanceToSegmentKm(a, origin, destination) > ROUTE_MISMATCH_KM
}

interface RawAircraft {
  hex: string
  flight?: string
  lat?: number
  lon?: number
  alt_baro?: number | string
  track?: number
  gs?: number
  t?: string
  r?: string
  seen?: number
  seen_pos?: number
}

/**
 * Fetches live ADS-B positions for every airborne aircraft near Denmark,
 * dropping stale positions, then enriches each with adsbdb.com's typical
 * route for its callsign where one resolves. Route is enrichment only —
 * aircraft with unresolved callsigns (military/GA/charter) are kept with
 * `route: null` rather than excluded. Lookups are budgeted per poll
 * (MAX_NEW_LOOKUPS_PER_POLL cold lookups, 8 concurrent); the adsbdb client
 * caches hits 6h (15min for confirmed-unknown).
 */
export const fetchLiveAircraft = cacheFeed(15, async () => {
  const res = await fetch(ADSB_URL, {
    cache: 'no-store',
    headers: { 'User-Agent': 'DanmarkMonitor/1.0' },
    signal: AbortSignal.timeout(5000),
  })
  if (!res.ok) throw new Error(`adsb.lol fetch failed: ${res.status}`)
  const json = await res.json() as { ac: RawAircraft[]; now: number }
  const age = (Date.now() - json.now) / 1000
  if (!Array.isArray(json.ac) || !Number.isFinite(age) || age < -10 || age > MAX_POS_AGE_S) {
    throw new Error('Invalid or stale ADS-B snapshot')
  }
  const candidates = json.ac
    .filter((a) => {
      if (!a.hex || !a.lat || !a.lon || !Number.isFinite(a.lat) || !Number.isFinite(a.lon)) return false
      if (a.lat < 54 || a.lat > 58.5 || a.lon < 7 || a.lon > 15.5) return false
      if (!Number.isFinite(a.alt_baro) || a.alt_baro === 0 || !Number.isFinite(a.track) || !Number.isFinite(a.gs)) return false
      const seen = a.seen_pos ?? a.seen ?? Infinity
      return Number.isFinite(seen) && seen >= 0 && seen + Math.max(0, age) <= MAX_POS_AGE_S
    })
    .map((a) => ({
      id: a.hex,
      callsign: a.flight?.trim() || a.r?.trim() || a.hex,
      positionAt: json.now - Math.round((a.seen_pos ?? a.seen!) * 1000),
      flight: a.flight?.trim(),
      lat: a.lat!, lon: a.lon!,
      alt: a.alt_baro as number,
      heading: a.track!,
      speed: a.gs!,
      category: a.t ?? '',
    }))

  // Registrations and transponder addresses are not flight callsigns.
  const routes = await lookupRoutes(candidates.flatMap((a) => a.flight ? [a.flight] : []), MAX_NEW_LOOKUPS_PER_POLL)

  const aircraft = candidates.map(({ flight, ...a }): Aircraft => {
    const route = flight ? routes.get(flight) ?? null : null
    return {
      ...a,
      callsignIsFallback: flight ? undefined : true,
      route,
      routeMismatch: route ? routeMismatch(a, route) : undefined,
    }
  })
  return { aircraft, updatedAt: new Date(json.now).toISOString() }
})
