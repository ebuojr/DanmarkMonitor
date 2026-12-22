import type { Ship, ShipType } from './ships.ts'

// Open Waters combines volunteer and coastal authority receivers. Reading it is
// free without a key for non-commercial use. The browser asks directly, which
// their terms welcome, so the service never needs anybody's contact details.
const API = 'https://ais.openwaters.io/v1/vessels'
const DENMARK = '53.9,6.5,58.6,16.2'

/** `credits` maps each contributing source to the wording it asks for. */
export interface LiveShips { ships: Ship[]; fetchedAt: number; credits: Record<string, string> }

const SOURCES: Record<string, string> = { aishub: 'AISHub', aisstream: 'aisstream.io', barentswatch: 'BarentsWatch (NLOD)', digitraffic: 'Fintraffic (CC BY 4.0)' }
/** Short names for tight places. The ship page prints the full wording. */
export const sourceNames = (credits: Record<string, string> = SOURCES) =>
  ['Open Waters AIS', ...Object.keys(credits).flatMap(id => SOURCES[id] ?? [])].join(', ')

interface Vessel {
  id: number
  geometry: { coordinates: [number, number] } | null
  properties: {
    kind?: string; name?: string; type?: number; msg_type?: string; length?: number; destination?: string
    sog?: number; cog?: number; heading?: number; seen?: string
  }
}

/** Ship types are two digits. The first gives the group, except for 3 and 5. */
export function shipTypeFromCode(code = 0): ShipType | null {
  // Private boats and naval vessels are left out, as in the recorded day.
  if (code === 35 || code === 36 || code === 37) return null
  if (code === 30) return 'fishing'
  if ((code >= 31 && code <= 34) || (code >= 50 && code <= 59)) return 'service'
  if (code >= 40 && code < 50 || code >= 60 && code < 70) return 'passenger'
  if (code >= 70 && code < 80) return 'cargo'
  if (code >= 80 && code < 90) return 'tanker'
  return 'other'
}

export function parseLiveShips(data: { features?: Vessel[]; attribution?: Record<string, string> }, now: number): LiveShips {
  if (!Array.isArray(data?.features)) throw new Error('Unexpected ship data')
  const ships = data.features.flatMap(({ id, geometry, properties: p }): Ship[] => {
    const type = shipTypeFromCode(p.type)
    const [lon, lat] = geometry?.coordinates ?? [NaN, NaN]
    if (p.kind !== 'vessel' || !type || !Number.isFinite(lon) || !Number.isFinite(lat)) return []
    // Small transmitters without a type are nearly always private boats.
    if (type === 'other' && !p.type && /ClassB|StaticDataReport/.test(p.msg_type ?? '')) return []
    const seen = Date.parse(p.seen ?? '')
    if (!Number.isFinite(seen) || now - seen > 25 * 60_000) return []
    // 102.3 knots and 360 degrees are the protocol's values for "not available".
    const knots = p.sog != null && p.sog < 102 ? p.sog : 0
    const course = [p.cog, p.heading].find(value => value != null && value >= 0 && value < 360)
    return [{
      id, lon, lat, type, knots, seen,
      name: p.name?.trim() || 'Skib ' + id,
      to: p.destination?.trim() ?? '',
      length: p.length && p.length <= 400 ? Math.round(p.length) : 0,
      course: knots < 0.7 ? null : course ?? null,
    }]
  })
  if (!ships.length) throw new Error('No ships received')
  ships.sort((a, b) => b.length - a.length || a.id - b.id)
  return { ships, fetchedAt: now, credits: data.attribution ?? {} }
}

async function get(url: string) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) })
  if (!res.ok) throw new Error('Ship data failed: ' + res.status)
  return res.json()
}

export async function fetchLiveShips() {
  return parseLiveShips(await get(API + '?bbox=' + DENMARK + '&max_age=20m'), Date.now())
}

/** The last six hours, broken wherever nobody heard the ship for 20 minutes. */
export function trackLines(track: { geometry?: { type: string; coordinates: unknown } | null; properties?: { times?: string[] } }): [number, number][][] {
  if (track.geometry?.type !== 'LineString') return []
  const points = track.geometry.coordinates as [number, number][]
  const lines: [number, number][][] = []
  let previous = -Infinity
  points.forEach((point, i) => {
    const time = Date.parse(track.properties?.times?.[i] ?? '')
    if (!lines.length || time - previous > 20 * 60_000) lines.push([])
    lines[lines.length - 1].push(point)
    previous = time
  })
  return lines
}

export async function fetchShipTrack(mmsi: number) {
  const from = new Date(Date.now() - 6 * 3_600_000).toISOString().slice(0, 19) + 'Z'
  return trackLines(await get(API + '/' + String(mmsi).padStart(9, '0') + '/track?from=' + from))
}
