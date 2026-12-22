import { AIRPORTS, airportPoint } from '@/lib/data/airports'
import { haversineKm } from '@/lib/geo'
import type { Aircraft } from '@/lib/types/flights'

const MINUTE = 60_000
const STEP = 5 * MINUTE
const KM_PER_KNOT = 1.852

export interface CopenhagenFlight {
  aircraft: Aircraft
  /** The other airport: where an arrival comes from or a departure is going. */
  iata: string
  city: string
  km: number
  /** Estimated landing, rounded to five minutes. Null when it is about to land. Arrivals only. */
  landing?: number | null
}

/** Minutes to landing: cruise at the present speed, then descend and approach at about 540 km/h plus the final turn. */
export function minutesToLanding(km: number, knots: number) {
  const descent = Math.min(km, 200)
  return 3 + descent / 9 + (km - descent) / (Math.max(knots, 250) * KM_PER_KNOT) * 60
}

/** Aircraft near Denmark whose typical route starts or ends in Copenhagen.
 * This is not a timetable: grounded, distant and unidentified flights are missing. */
export function copenhagenFlights(aircraft: Aircraft[], direction: 'A' | 'D', now: number): CopenhagenFlight[] {
  const cph = AIRPORTS.CPH
  return aircraft.flatMap(a => {
    if (!a.route || a.routeMismatch) return []
    const { origin, destination } = a.route
    const [here, other] = direction === 'A' ? [destination, origin] : [origin, destination]
    if (here.iata !== 'CPH' || other.iata === 'CPH') return []
    const km = haversineKm(a, cph)
    // Typical routes can belong to another leg. Far out, the course must agree with the direction.
    if (km > 100) {
      const course = a.heading * Math.PI / 180
      const north = cph.lat - a.lat
      const east = (cph.lon - a.lon) * Math.cos(a.lat * Math.PI / 180)
      const approaching = north * Math.cos(course) + east * Math.sin(course) > 0
      if (approaching !== (direction === 'A')) return []
    }
    const minutes = minutesToLanding(km, a.speed)
    return [{
      aircraft: a, iata: other.iata, km,
      city: airportPoint(other.iata)?.name ?? (other.municipality || other.name || other.iata),
      ...(direction === 'A' && { landing: minutes < 6 ? null : Math.round((now + minutes * MINUTE) / STEP) * STEP }),
    }]
  }).sort((a, b) => a.km - b.km)
}
