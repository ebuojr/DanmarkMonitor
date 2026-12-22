import type { BoardFlight } from '@/lib/types/flights'
import { BOARD_CLOCK, boardDate, cellText, currentBoard, fetchBoard } from '@/lib/api/board-html'
import { isDelayed } from '@/lib/api/board-time'
import { danishInstant } from '@/lib/api/copenhagen'

// Esbjerg prints its board into the page. Most flights are helicopters to
// North Sea platforms, which have no airport code.
const EBJ_URL = 'https://esbjergairport.dk/'
const EBJ_DESTINATIONS: Record<string, string> = { STAVANGER: 'SVG' }
const STALE_MS = 6 * 3_600_000

export async function fetchEbjBoard(direction: 'A' | 'D'): Promise<BoardFlight[]> {
  const html = await (await fetchBoard(EBJ_URL + (direction === 'A' ? 'ankomster/' : 'afgange/'), 'EBJ')).text()
  // The page repeats the same table for phones. The first one is enough.
  const table = html.match(/<table[^>]*\beawidget\b[^>]*>([\s\S]*?)<\/table>/i)?.[1]
  // The heading tells the two directions apart.
  if (!table || !new RegExp(`<th[^>]*>\\s*${direction === 'A' ? 'Fra' : 'Til'}\\s*</th>`, 'i').test(table)) throw new Error('EBJ table missing')
  const stamp = /Updated:\s*(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d)/.exec(table)
  if (stamp && !(Date.now() - danishInstant(stamp[1] + 'T' + stamp[2]) < STALE_MS)) throw new Error('Stale EBJ board')

  const flights: BoardFlight[] = []
  let scheduledDate: string | undefined
  // Date cells sit between the rows, outside any <tr>.
  for (const [part] of table.matchAll(/<td[^>]*colspan[^>]*>[\s\S]*?<\/td>|<tr\b[^>]*>(?:(?!<\/tr>)[\s\S])*<\/tr>/gi)) {
    const date = /^(\d{2})-(\d{2})-(\d{4})$/.exec(cellText(part))
    if (date) {
      scheduledDate = boardDate(date[3], date[2], date[1])
      continue
    }
    const cells = [...part.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(cell => cellText(cell[1]))
    // An unfamiliar divider may start another day. No date is better than the wrong one.
    if (cells.length < 5) scheduledDate = undefined
    if (cells.length !== 5 || !BOARD_CLOCK.test(cells[2])) continue
    const [city, flightNo, scheduled, estimate, status] = cells
    const expected = BOARD_CLOCK.test(estimate) ? estimate : scheduled
    flights.push({
      flightNo, city, scheduledDate, scheduled, expected, status, airline: '',
      otherIata: EBJ_DESTINATIONS[city.toUpperCase()],
      delayed: isDelayed(scheduled, expected),
    })
  }
  if (!flights.length && /<td[^>]*>\s*\d{1,2}[.:]\d{2}/.test(table)) throw new Error('Unreadable EBJ rows')
  return currentBoard(flights, 'EBJ')
}
