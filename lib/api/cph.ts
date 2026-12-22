import type { BoardFlight } from '@/lib/types/flights'
import { isDelayed } from '@/lib/api/board-time'
import { danishTime } from '@/lib/api/copenhagen'

// CPH's own site API — undocumented, unofficial. Treat as change-without-notice.
const CPH_URL = 'https://www.cph.dk/api/FlightInformation/GetFlightInfoTable'

interface RawFlight {
  ExpectedDateTime?: string
  ScheduledDateTime: string
  Delayed?: boolean
  Airline?: string
  Destination?: string
  DestinationName?: string
  IataDestination?: string
  Iata: string
  Gate?: string
  Terminal?: string
  Status?: string
}

// Quantize the query window so the URL is stable across the fetch-cache
// lifetime — Next's Data Cache keys on the full URL, so millisecond-precision
// timestamps would guarantee a cache miss (and a CPH hit) on every request.
const WINDOW_STEP_MS = 10 * 60 * 1000

function localDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T/.test(value) || !Number.isFinite(Date.parse(value))) throw new Error('Invalid CPH timestamp')
  // Offset-free timestamps are airport wall times, regardless of server zone.
  return /Z$|[+-]\d\d:\d\d$/.test(value) ? danishTime(Date.parse(value)).slice(0, 10) : value.slice(0, 10)
}

export async function fetchCphBoard(direction: 'A' | 'D'): Promise<BoardFlight[]> {
  const now = Math.floor(Date.now() / WINDOW_STEP_MS) * WINDOW_STEP_MS
  const startDateTime = new Date(now - 60 * 60 * 1000).toISOString()
  const endDateTime = new Date(now + 6 * 60 * 60 * 1000).toISOString()

  const url = new URL(CPH_URL)
  url.searchParams.set('direction', direction)
  url.searchParams.set('userQuery', '*:*')
  url.searchParams.set('startDateTime', startDateTime)
  url.searchParams.set('endDateTime', endDateTime)
  url.searchParams.set('language', 'da')

  const res = await fetch(url.toString(), {
    next: { revalidate: 120 },
    headers: { 'User-Agent': 'Mozilla/5.0' },
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) throw new Error(`CPH fetch failed: ${res.status}`)
  const json = await res.json() as RawFlight[]

  return json
    .map((f) => {
      const scheduled = f.ScheduledDateTime
      const expected = f.ExpectedDateTime || scheduled
      const terminal = typeof f.Terminal === 'string' ? f.Terminal.trim() : ''
      return {
        flightNo: (f.Iata ?? '').trim(),
        otherIata: typeof f.IataDestination === 'string' ? f.IataDestination.trim().toUpperCase() || undefined : undefined,
        airline: (f.Airline ?? '').trim(),
        city: (f.DestinationName ?? f.Destination ?? '').trim(),
        scheduledDate: localDate(scheduled),
        expectedDate: localDate(expected),
        scheduled,
        expected,
        // CPH also sets Delayed on early arrivals. Use the actual difference
        // when an expected time is available.
        delayed: f.ExpectedDateTime ? isDelayed(scheduled, expected) : (f.Delayed ?? false),
        gate: f.Gate || undefined,
        terminal: terminal ? terminal.replace(/^(?:terminal\s*)?/i, 'Terminal ') : undefined,
        status: typeof f.Status === 'string' ? f.Status.trim().replace(/^\d+$/, '') : '',
      }
    })
    // The local 02:xx hour occurs twice when daylight saving ends.
    .sort((a, b) => Date.parse(a.scheduled) - Date.parse(b.scheduled))
    .slice(0, 40)
}
