import type { BoardFlight } from '@/lib/types/flights'
import { isDelayed } from '@/lib/api/board-time'
import { danishTime } from '@/lib/api/copenhagen'

// Aarhus Airport server-renders a tabbed flight table on this page — no
// documented API. Missing markup is distinct from a genuinely empty board.
const AAR_URL = 'https://www.aar.dk/flytider/'

// The table has no codes. Exact labels for direct routes verified on
// https://www.aar.dk/destination/{slug}/ (2026-12-21), scoped to this feed.
const AAR_DESTINATIONS: Record<string, string> = {
  ANTALYA: 'AYT', GDANSK: 'GDN', GDAŃSK: 'GDN', HURGHADA: 'HRG', KATOWICE: 'KTW',
  KORFU: 'CFU', KØBENHAVN: 'CPH', MADEIRA: 'FNC', MALAGA: 'AGP', MÁLAGA: 'AGP',
  MALLORCA: 'PMI', OSLO: 'OSL', RIGA: 'RIX', ZADAR: 'ZAD',
}

// Rows look like:
// <tr> <td>21:10<span> </span></td> <td>London <span>FR713</span></td> <td>Ryanair</td> <td class="text-center">4</td> <td></td> </tr>
// Delayed arrivals carry the new time in the first span, e.g. <span>(11:23)</span>.
// Whitespace- and attribute-tolerant on purpose: the exact-markup version of
// this regex silently emptied the board when the page's formatting shifted.
const ROW_RE =
  /<tr[^>]*>\s*<td[^>]*>\s*(\d{1,2}[.:]\d{2})\s*<span[^>]*>([^<]*)<\/span>\s*<\/td>\s*<td[^>]*>\s*([^<]+?)\s*<span[^>]*>\s*([^<]+?)\s*<\/span>\s*<\/td>\s*<td[^>]*>\s*([^<]*?)\s*<\/td>\s*<td[^>]*>\s*([^<]*?)\s*<\/td>\s*<td[^>]*>\s*([^<]*?)\s*<\/td>\s*<\/tr>/i

function parseTable(html: string, sectionId: string, today: string): BoardFlight[] {
  const tab = `id="${sectionId}"`
  const sectionStart = html.indexOf(tab)
  if (sectionStart === -1) throw new Error('AAR section missing')
  // The tabs are adjacent divs. Never borrow the other direction's rows
  // if the requested panel has lost its table or closing tag.
  const section = html.slice(sectionStart + tab.length).split(/<\/div\s*>|\bid=["']nav-(?:arrivals|departures)["']/i, 1)[0]
  const tbody = section.match(/<tbody\b[^>]*>([\s\S]*?)<\/tbody>/i)?.[1]
  if (tbody === undefined) throw new Error('AAR table missing')

  const flights: BoardFlight[] = []
  let scheduledDate: string | undefined
  for (const [row] of tbody.matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)) {
    if (/\bdate-info\b/i.test(row)) {
      const marker = row.match(/<label[^>]*>\s*(\d{2})-(\d{2})-(\d{4})\s*<\/label>/i)
      if (!marker) throw new Error('Unreadable AAR date')
      const date = `${marker[3]}-${marker[2]}-${marker[1]}`
      const stamp = Date.parse(date)
      if (!Number.isFinite(stamp) || new Date(stamp).toISOString().slice(0, 10) !== date || date < today) {
        throw new Error('Invalid or stale AAR date')
      }
      // Only tomorrow's divider confirms the unlabelled first block is
      // today's. Compare ISO calendar dates, independent of DST day length.
      if (!scheduledDate && stamp - Date.parse(today) === 86_400_000) {
        for (const flight of flights) flight.scheduledDate = today
      }
      scheduledDate = date
      continue
    }
    const m = row.match(ROW_RE)
    if (!m) continue
    const [, scheduled, delayInfo, city, flightNo, airline, gate, status] = m
    const delayMatch = delayInfo.match(/(\d{1,2}[.:]\d{2})/)
    const expected = delayMatch ? delayMatch[1] : scheduled
    const label = city.trim().toUpperCase()
    flights.push({
      flightNo,
      otherIata: label === 'LONDON' && /^FR\d/.test(flightNo) ? 'STN' : AAR_DESTINATIONS[label],
      airline: airline.trim(),
      city: city.trim(),
      scheduledDate,
      scheduled,
      expected,
      delayed: delayMatch ? isDelayed(scheduled, expected) : false,
      gate: gate || undefined,
      status: status.trim().replace(/^\d+$/, ''),
    })
  }
  if (!flights.length && /<td[^>]*>\s*\d{1,2}[.:]\d{2}/.test(tbody)) throw new Error('Unreadable AAR rows')
  return flights
}

export async function fetchAarBoard(direction: 'A' | 'D'): Promise<BoardFlight[]> {
  // The undated URL can serve a days-old cached copy of the timetable.
  const today = danishTime(Date.now()).slice(0, 10)
  const res = await fetch(AAR_URL + '?date=' + today, {
    next: { revalidate: 300 },
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; DanmarkMonitor/1.0)' },
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) throw new Error(`AAR fetch failed: ${res.status}`)
  // The page already orders today and tomorrow. Sorting by time alone
  // would surface tomorrow's early flights first.
  return parseTable(await res.text(), direction === 'A' ? 'nav-arrivals' : 'nav-departures', today).slice(0, 40)
}
