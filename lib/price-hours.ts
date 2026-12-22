import type { PricePoint } from '@/lib/types/prices'

export type Zone = 'dk1' | 'dk2'

export interface PriceHour {
  startUTC: string
  /** Danish clock time, as in "13:00–14:00". */
  label: string
  /** Set on both of the hours that share a label when summer time ends. */
  repeat?: 'first' | 'second'
  /** Average of the hour's four quarters in øre/kWh, or null if one is missing. */
  dk1: number | null
  dk2: number | null
}

const HOUR = 3_600_000
const QUARTERS = 4

/** Adds whole hundredths, so that an exact half rounds as a reader would expect. */
const mean = (values: number[]) => values.reduce((sum, value) => sum + Math.round(value * 100), 0) / values.length / 100

function average(points: PricePoint[], zone: Zone, expected: number) {
  const values = points.map(point => point[zone]).filter(value => value != null)
  return points.length === expected && values.length === expected ? mean(values) : null
}

/**
 * The day in hours. They are grouped by UTC, since a day is 23 or 25 hours long
 * when the clocks change, and 02:00 then comes twice or not at all.
 */
export function priceHours(series: PricePoint[] = []): PriceHour[] {
  const groups = new Map<number, PricePoint[]>()
  for (const point of series) {
    const hour = Math.floor(Date.parse(point.startUTC ?? '') / HOUR)
    if (!Number.isFinite(hour)) continue
    groups.set(hour, [...groups.get(hour) ?? [], point])
  }
  const hours = [...groups].sort(([a], [b]) => a - b).map(([hour, points]): PriceHour => {
    const local = Number(points[0].hourDK.slice(11, 13))
    const clock = (value: number) => String(value % 24).padStart(2, '0') + ':00'
    return {
      startUTC: new Date(hour * HOUR).toISOString(), label: clock(local) + '–' + clock(local + 1),
      dk1: average(points, 'dk1', QUARTERS), dk2: average(points, 'dk2', QUARTERS),
    }
  })
  return hours.map((hour, i) => hour.label === hours[i + 1]?.label ? { ...hour, repeat: 'first' }
    : hour.label === hours[i - 1]?.label ? { ...hour, repeat: 'second' } : hour)
}

/** The cheapest and dearest known hours, and the average of a complete day. */
export function priceRange(hours: PriceHour[], zone: Zone) {
  const known = hours.filter(hour => hour[zone] != null)
  if (!known.length) return null
  const value = (hour: PriceHour) => hour[zone] as number
  return {
    low: known.reduce((best, hour) => value(hour) < value(best) ? hour : best),
    high: known.reduce((best, hour) => value(hour) > value(best) ? hour : best),
    average: known.length === hours.length ? known.reduce((sum, hour) => sum + value(hour), 0) / hours.length : null,
  }
}

/** The hour that contains a quarter. */
export const isInHour = (hour: PriceHour, point: PricePoint | null) =>
  !!point?.startUTC && Math.floor(Date.parse(point.startUTC) / HOUR) * HOUR === Date.parse(hour.startUTC)
