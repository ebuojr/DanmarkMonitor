import type { BoardFlight } from '@/lib/types/flights'
import { BOARD_CLOCK, boardDate, cellText, currentBoard, fetchBoard } from '@/lib/api/board-html'
import { isDelayed } from '@/lib/api/board-time'

// Sønderborg prints both boards into one page.
const SGD_URL = 'https://sonderborg-lufthavn.dk/flytider-i-soenderborg-lufthavn-se-afgang-og-ankomst-her/'
const SGD_DESTINATIONS: Record<string, string> = { KØBENHAVN: 'CPH' }
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec']

function cell(row: string, name: string) {
  return row.match(new RegExp(`flightinfo__table__cell ${name}\\b[^>]*>([\\s\\S]*?)</div>`, 'i'))?.[1] ?? ''
}

export async function fetchSgdBoard(direction: 'A' | 'D'): Promise<BoardFlight[]> {
  const html = await (await fetchBoard(SGD_URL, 'SGD')).text()
  const [departures, arrivals] = [html.search(/class="[^"]*\bdepart-table\b/), html.search(/class="[^"]*\barrival-table\b/)]
  // Never read one direction's rows as the other's.
  if (departures < 0 || arrivals < departures) throw new Error('SGD tables missing')
  const section = direction === 'A' ? html.slice(arrivals) : html.slice(departures, arrivals)
  const rows = section.split(/<div\s[^>]*\bflightinfo__table__list__item\b/).slice(1)
  if (!rows.length && /\btime-(?:old|new)\b/.test(section)) throw new Error('Unreadable SGD rows')

  const flights = rows.map((row): BoardFlight => {
    const date = /(\d{1,2})\.\s*([a-z]{3})[a-z]*\.?\s*(\d{4})/i.exec(cellText(cell(row, 'date')))
    const [scheduled = '', estimate = ''] = cellText(cell(row, 'time')).split(' ')
    const dest = /^(?:Til|Fra):\s*(.+?)\s*Fly:\s*(\S*)$/i.exec(cellText(cell(row, 'dest')))
    if (!date || !dest || !BOARD_CLOCK.test(scheduled)) throw new Error('Unreadable SGD row')
    const expected = BOARD_CLOCK.test(estimate) ? estimate : scheduled
    return {
      flightNo: dest[2],
      otherIata: SGD_DESTINATIONS[dest[1].toUpperCase()],
      airline: cellText(cell(row, 'firm')),
      city: dest[1],
      scheduledDate: boardDate(date[3], MONTHS.indexOf(date[2].toLowerCase()) + 1, date[1]),
      scheduled,
      expected,
      delayed: isDelayed(scheduled, expected),
      status: cellText(cell(row, 'status')),
    }
  })
  return currentBoard(flights, 'SGD')
}
