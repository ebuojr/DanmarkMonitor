import type { Locale } from './i18n/locale'

export const SHIP_TYPES = [
  { type: 'passenger', color: '#c084fc' },
  { type: 'cargo', color: '#34d399' },
  { type: 'tanker', color: '#fb923c' },
  { type: 'fishing', color: '#facc15' },
  { type: 'service', color: '#38bdf8' },
  { type: 'other', color: '#cbd5e1' },
] as const
export type ShipType = typeof SHIP_TYPES[number]['type']
export const shipType = (type: string) => SHIP_TYPES.find(t => t.type === type) ?? SHIP_TYPES[SHIP_TYPES.length - 1]

export interface ShipTrack {
  /** The MMSI number when live. In the recording, stable within its day. */
  id: number
  name: string
  type: ShipType
  /** Metres, 0 when unknown. */
  length: number
  /** Destination as typed by the crew. */
  to: string
  /** Flat list of second of the UTC day, longitude, latitude and knots. */
  track: number[]
}
export interface ShipHour { date: string; hour: number; ships: ShipTrack[] }
export interface Ship extends Omit<ShipTrack, 'track'> {
  lon: number
  lat: number
  knots: number
  /** Degrees from north. Null while the ship lies still. */
  course: number | null
  /** When the position was received. Live ships only. */
  seen?: number
}

const FIELDS = 4
// Longer silence means the ship left coverage. Never draw across it.
const GAP = 1200

export function shipAt({ track, ...ship }: ShipTrack, second: number): Ship | null {
  let next = 0
  while (next < track.length && track[next] <= second) next += FIELDS
  const last = next - FIELDS
  if (last < 0) return null
  const [time, lon, lat, knots] = track.slice(last, next)
  if (next >= track.length || track[next] - time > GAP) return second - time <= GAP * 0.75 ? { ...ship, lon, lat, knots, course: heading(track, last - FIELDS, last, knots) } : null
  const share = (second - time) / (track[next] - time)
  return {
    ...ship,
    lon: lon + (track[next + 1] - lon) * share,
    lat: lat + (track[next + 2] - lat) * share,
    knots: knots + (track[next + 3] - knots) * share,
    course: heading(track, last, next, knots),
  }
}

function heading(track: number[], from: number, to: number, knots: number) {
  if (from < 0 || knots < 0.7) return null
  const east = (track[to + 1] - track[from + 1]) * Math.cos(track[to + 2] * Math.PI / 180)
  const north = track[to + 2] - track[from + 2]
  return east || north ? (Math.atan2(east, north) * 180 / Math.PI + 360) % 360 : null
}

/** The part of the track already sailed, ending at the ship. */
export function wake(ship: ShipTrack, second: number): [number, number][] {
  const points: [number, number][] = []
  let previous = -Infinity
  for (let i = 0; i < ship.track.length && ship.track[i] <= second; i += FIELDS) {
    if (ship.track[i] - previous > GAP) points.length = 0
    previous = ship.track[i]
    points.push([ship.track[i + 1], ship.track[i + 2]])
  }
  const now = shipAt(ship, second)
  if (now) points.push([now.lon, now.lat])
  return points
}

/** The replay runs at the present time of day on the recorded date. */
export function replayMoment(date: string, now: number) {
  return Date.parse(date + 'T00:00:00Z') + now % 86_400_000
}

/** Ships without a name are numbered in Danish when they are read. */
export const shipName = (name: string, locale: Locale = 'da') => locale === 'en' ? name.replace(/^Skib (?=\d+$)/, 'Ship ') : name

export function knotsLabel(knots: number, locale: Locale = 'da') {
  const english = locale === 'en'
  if (knots < 0.7) return english ? 'Not moving' : 'Ligger stille'
  return knots.toLocaleString(english ? 'en-GB' : 'da-DK', { maximumFractionDigits: 1, minimumFractionDigits: 1 }) + (english ? ' knots' : ' knob')
}
