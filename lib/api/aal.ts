import type { BoardFlight } from '@/lib/types/flights'
import { BOARD_CLOCK, boardDate, currentBoard, fetchBoard } from '@/lib/api/board-html'
import { isDelayed } from '@/lib/api/board-time'
import { danishTime } from '@/lib/api/copenhagen'

// The JSON behind the timetable on https://aal.dk — undocumented, no auth.
const AAL_URL = 'https://aal.dk/json/'

// The feed has no airport codes. Exact labels seen on 2026-12-22 only.
const AAL_DESTINATIONS: Record<string, string> = {
  AMSTERDAM: 'AMS', 'GRAN CANARIA': 'LPA', HURGHADA: 'HRG', KØBENHAVN: 'CPH', 'LONDON/GATWICK': 'LGW',
  MALAGA: 'AGP', RØNNE: 'RNN', TENERIFE: 'TFS', VAGAR: 'FAE',
}

interface RawFlight {
  destination?: string
  origin?: string
  flightNumber?: string
  date?: string
  operator?: string
  gate?: string
  status?: string
  estimatedTimeDeparture?: string
  plannedTimeDeparture?: string
  estimatedTimeArrival?: string
  plannedTimeArrival?: string
}

export async function fetchAalBoard(direction: 'A' | 'D'): Promise<BoardFlight[]> {
  // Start an hour back, so a delayed flight stays on the board.
  const start = danishTime(Date.now() - 3_600_000).slice(0, 13) + ':00'
  const res = await fetchBoard(`${AAL_URL}${direction === 'A' ? 'ankomster' : 'afgange'}?start=${start}&hours=24`, 'AAL')
  const json = await res.json() as { results?: RawFlight[] }
  if (!Array.isArray(json.results)) throw new Error('Invalid AAL board')
  return currentBoard(json.results.map(f => {
    const scheduled = (direction === 'A' ? f.plannedTimeArrival : f.plannedTimeDeparture) ?? ''
    const estimate = (direction === 'A' ? f.estimatedTimeArrival : f.estimatedTimeDeparture) ?? ''
    const day = /^(\d{4})-(\d\d)-(\d\d)$/.exec(f.date ?? '')
    if (!BOARD_CLOCK.test(scheduled) || !day) throw new Error('Unreadable AAL flight')
    const expected = BOARD_CLOCK.test(estimate) ? estimate : scheduled
    const city = ((direction === 'A' ? f.origin : f.destination) ?? '').trim()
    return {
      flightNo: (f.flightNumber ?? '').trim(),
      otherIata: AAL_DESTINATIONS[city.toUpperCase()],
      airline: (f.operator ?? '').trim(),
      city: city === 'Vagar' ? 'Vágar' : city,
      scheduledDate: boardDate(day[1], day[2], day[3]),
      scheduled,
      expected,
      delayed: isDelayed(scheduled, expected),
      // "Gate 6", or "Hall 2" for arrivals. gateLabel() names it.
      gate: (f.gate ?? '').replace(/^(?:gate|hall)\s*/i, '').trim() || undefined,
      status: (f.status ?? '').trim(),
    }
  }), 'AAL')
}
