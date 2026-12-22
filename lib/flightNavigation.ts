import { danishInstant, danishTime } from '@/lib/api/copenhagen'
import { estimatedDate } from '@/lib/api/board-time'
import { AIRPORTS, airportPoint } from '@/lib/data/airports'
import { distanceToSegmentKm } from '@/lib/geo'
import type { Aircraft, AirportCode, BoardFlight, FlightsResponse } from '@/lib/types/flights'

export { AIRPORTS }
export type { AirportPoint } from '@/lib/data/airports'

export interface BoardSelection {
  airport: AirportCode
  direction: 'A' | 'D'
  flight: BoardFlight
}

/** Scheduled endpoints only. No flight position or path is inferred from them. */
export function scheduledRoute({ airport, direction, flight }: BoardSelection) {
  const local = AIRPORTS[airport]
  const other = airportPoint(flight.otherIata?.trim().toUpperCase() ?? '')
  if (!other || other.iata === airport) return null
  return direction === 'A' ? { origin: other, destination: local } : { origin: local, destination: other }
}

// Selected board operators (https://www.iata.org/en/about/members/airline-list/
// and https://www.faa.gov/air_traffic/publications/atpubs/cnt_html/chap3_section_1.html).
// Keep subsidiaries distinct. An unrelated operator with the same flight
// number, or an alphanumeric ATC callsign with similar digits, isn't evidence.
const ICAO: Record<string, string> = {
  '6I': 'MMD', A3: 'AEE', AF: 'AFR', AY: 'FIN', BA: 'BAW', BT: 'BTI', CA: 'CCA',
  D8: 'NSZ', DK: 'VKG', DX: 'DTR', DY: 'NOZ', EK: 'UAE', EW: 'EWG', EY: 'ETD',
  FI: 'ICE', FR: 'RYR', GL: 'GRL', IB: 'IBE', JU: 'ASL', KL: 'KLM', LG: 'LGL',
  LH: 'DLH', LO: 'LOT', LX: 'SWR', ME: 'MEA', OS: 'AUA', OU: 'CTN', PC: 'PGT',
  QR: 'QTR', RC: 'FLI', RK: 'RUK', SK: 'SAS', SN: 'BEL', SQ: 'SIA', TG: 'THA',
  TK: 'THY', TO: 'TVF', TP: 'TAP', V7: 'VOE', VF: 'TKJ', VN: 'HVN', VY: 'VLG',
  W4: 'WMT', W6: 'WZZ', XQ: 'SXS',
}

function flightNumber(value: string) {
  const match = /^([A-Z]{3}|[A-Z][A-Z0-9]|\d[A-Z])[ -]?(\d{1,4})([A-Z]?)$/.exec(value.trim().toUpperCase())
  if (!match || Number(match[2]) === 0) return null
  return (ICAO[match[1]] ?? match[1]) + Number(match[2]) + match[3]
}

const MINUTE = 60_000
const HALF_DAY = 720 * MINUTE

/** Offset-free times are Copenhagen wall clocks. Skip the missing spring hour
 * and ambiguous autumn hour unless the feed supplies an explicit UTC offset. */
function localInstant(local: string) {
  const instant = danishInstant(local)
  return Number.isFinite(danishInstant(local, instant - 1)) ? NaN : instant
}

function isoInstant(value: string, day?: string) {
  const parts = /^(\d{4}-\d\d-\d\dT\d\d:\d\d)(:\d\d)?(?:\.\d+)?(Z|[+-]\d\d:\d\d)?$/.exec(value)
  if (!parts) return NaN
  const instant = parts[3] ? Date.parse(value) : localInstant(parts[1] + (parts[2] ?? ':00'))
  if (!Number.isFinite(instant) || (day && !danishTime(instant).startsWith(day + 'T'))) return NaN
  return instant
}

function expectedTime(flight: BoardFlight) {
  const { scheduled, scheduledDate, expectedDate } = flight
  const expected = flight.expected || scheduled
  if (scheduled.includes('T')) {
    const plan = isoInstant(scheduled, scheduledDate)
    const estimate = isoInstant(expected, expectedDate)
    return Math.abs(estimate - plan) < HALF_DAY ? estimate : NaN
  }
  const clock = /^(?:[01]?\d|2[0-3])[.:][0-5]\d$/
  if (!scheduledDate || !clock.test(scheduled) || !clock.test(expected)) return NaN
  const planned = scheduled.replace('.', ':').padStart(5, '0')
  const estimate = expected.replace('.', ':').padStart(5, '0')
  const plan = localInstant(scheduledDate + 'T' + planned + ':00')
  if (!Number.isFinite(plan)) return NaN

  // Regional estimates are clock-only. Resolve a delay past midnight or an
  // early arrival the previous evening by shifting the calendar date, not
  // the UTC instant (Copenhagen has both 23-hour and 25-hour days).
  const day = estimatedDate(flight)
  const time = localInstant(day + 'T' + estimate + ':00')
  return Math.abs(time - plan) < HALF_DAY ? time : NaN
}

function fresh(instant: number, now: number) {
  return now - instant >= -10_000 && now - instant <= MINUTE
}

/** Search, the map and counts all expire the same individual observations. */
export function currentFlights(data: FlightsResponse['data'] | undefined, now: number) {
  if (!data || !fresh(Date.parse(data.updatedAt), now)) return null
  const aircraft = data.aircraft.filter(a => a.positionAt === undefined || fresh(a.positionAt, now))
  return aircraft.length === data.aircraft.length ? data : { ...data, aircraft }
}

/** One unique, timely operator/number match. A typical adsbdb route can veto
 * a conflicting match, but can never independently identify a flight. */
export function matchBoardFlight(
  selection: BoardSelection,
  live: FlightsResponse['data'] | undefined,
  now: number,
): Aircraft | null {
  if (!live || !fresh(Date.parse(live.updatedAt), now)) return null
  const { airport, direction, flight } = selection
  if (/cancel|aflys|landed|landet|arrived|ankommet|baggage|bagage|divert|omdiriger/i.test(flight.status)) return null
  const first = flightNumber(flight.flightNo)
  if (!first) return null
  // The regional ADS-B feed only covers the portion near Denmark. Allow a
  // short buffer for differences between gate times and actual takeoff/landing.
  const until = (expectedTime(flight) - now) / MINUTE
  const lead = direction === 'A' ? until : -until
  if (!(lead >= -15 && lead <= 90)) return null

  const numbers = new Set([first, ...(flight.flightAliases ?? []).map(flightNumber).filter(Boolean)])
  const other = flight.otherIata?.trim().toUpperCase()
  if (other && (other === airport || !/^[A-Z]{3}$/.test(other))) return null
  const route = scheduledRoute(selection)
  let found: Aircraft | null = null
  for (const plane of live.aircraft) {
    if (plane.callsignIsFallback || !numbers.has(flightNumber(plane.callsign))) continue
    if (plane.positionAt !== undefined && !fresh(plane.positionAt, now)) continue
    if (!Number.isFinite(plane.lat) || !Number.isFinite(plane.lon) ||
        Math.abs(plane.lat) > 90 || Math.abs(plane.lon) > 180) continue
    if (plane.routeMismatch) continue
    if (plane.route) {
      const { origin, destination } = plane.route
      const local = direction === 'A' ? destination : origin
      const remote = direction === 'A' ? origin : destination
      if (local.iata !== airport || remote.iata === airport || (other && remote.iata !== other)) continue
    }
    if (route && distanceToSegmentKm(plane, route.origin, route.destination) > 150) continue
    if (found) return null
    found = plane
  }
  return found
}
