import type { BoardFlight } from '@/lib/types/flights'
import { estimatedDate } from '@/lib/api/board-time'
import { danishTime } from '@/lib/api/copenhagen'
import { decodeEntities } from '@/lib/api/entities'

export const BOARD_CLOCK = /^(?:[01]?\d|2[0-3])[.:][0-5]\d$/

/** Readable text from one table cell. */
export function cellText(html: string) {
  return decodeEntities(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()
}

/** A calendar date as YYYY-MM-DD, or an error for something like 31 February. */
export function boardDate(year: string | number, month: string | number, day: string | number) {
  const date = [year, String(month).padStart(2, '0'), String(day).padStart(2, '0')].join('-')
  const stamp = Date.parse(date)
  if (!Number.isFinite(stamp) || new Date(stamp).toISOString().slice(0, 10) !== date) throw new Error('Unreadable board date')
  return date
}

/** Today's and later flights, with yesterday's that are delayed past midnight.
 * A board that ends before yesterday is an old copy, not an empty one. */
export function currentBoard(flights: BoardFlight[], name: string) {
  const now = Date.now()
  const today = danishTime(now).slice(0, 10)
  const yesterday = new Date(Date.parse(today) - 86_400_000).toISOString().slice(0, 10)
  const date = (f: BoardFlight) => estimatedDate(f) ?? today
  if (flights.length && flights.every(f => date(f) < yesterday)) throw new Error(`Stale ${name} board`)
  return flights.filter(f => date(f) >= today).slice(0, 40)
}

export async function fetchBoard(url: string, name: string) {
  const res = await fetch(url, {
    next: { revalidate: 120 },
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; DanmarkMonitor/1.0)' },
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) throw new Error(`${name} fetch failed: ${res.status}`)
  return res
}
