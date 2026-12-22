import type { BoardFlight } from '@/lib/types/flights'
import { isDelayed, parseBoardTime } from '@/lib/api/board-time'
import { danishTime } from '@/lib/api/copenhagen'

// Billund's own site — undocumented Umbraco surface controller, no auth.
// Treat as change-without-notice, same as CPH.
const BLL_ARRIVALS_URL = 'https://www.bll.dk/umbraco/surface/FtpData/ArrivalFlightsData'
const BLL_DEPARTURES_URL = 'https://www.bll.dk/umbraco/surface/FtpData/DepartureFlightsData'
const CLOCK = /^(?:[01]?\d|2[0-3])[.:][0-5]\d$/

// Most BLL rows have a null Code. Exact Billund labels only, cross-checked
// with https://www.bll.dk/umbraco/surface/destination/GetDestinations and
// /getMapdata on 2026-12-21. No best-guess match for labels like "London".
const BLL_DESTINATIONS: Record<string, string> = {
  ALICANTE: 'ALC', AMSTERDAM: 'AMS', ANTALYA: 'AYT', BARCELONA: 'BCN', BERGEN: 'BGO',
  BORNHOLM: 'RNN', BUDAPEST: 'BUD', 'BUKAREST OTP': 'OTP', CHANIA: 'CHQ', CLUJ: 'CLJ',
  COPENHAGEN: 'CPH', EDINBURGH: 'EDI', 'FAROE ISLANDS': 'FAE', FRANKFURT: 'FRA',
  FÆRØERNE: 'FAE', GDANSK: 'GDN', 'GRAN CANARIA': 'LPA', HELSINKI: 'HEL', IASI: 'IAS',
  KØBENHAVN: 'CPH', 'LONDON LGW': 'LGW', 'LONDON LHR': 'LHR', LYON: 'LYS', MALAGA: 'AGP',
  MALLORCA: 'PMI', MALTA: 'MLA', NAPOLI: 'NAP', NICE: 'NCE', OSLO: 'OSL', 'PARIS CDG': 'CDG',
  PORTO: 'OPO', RIGA: 'RIX', 'SAL CAP VERDE': 'SID', 'STOCKHOLM ARN': 'ARN', TALLINN: 'TLL',
  TENERIFE: 'TFS', TIRANA: 'TIA', VILNIUS: 'VNO', WARSAW: 'WAW', WARSZAWA: 'WAW',
}

interface RawAirport {
  Code: string | null
  Name: string
}

interface RawFlightCode {
  Code: string
  Airline: { Code: string; Name: string }
}

interface RawFlight {
  DepartureAirport: RawAirport
  ArrivalAirport: RawAirport
  AdministratingFlightCode: RawFlightCode
  OtherFlightCodes?: RawFlightCode[]
  Flights?: { FlightCode: string }[]
  ScheduledDepartureTime?: string
  ScheduledTime: string | null
  EstimatedTime: string | null
  Status: string | number | null
  StatusComment: string | null
}

interface RawBoard {
  CacheTime?: string
  Today: RawFlight[]
  Tomorrow: RawFlight[]
}

export async function fetchBllBoard(direction: 'A' | 'D'): Promise<BoardFlight[]> {
  const url = direction === 'A' ? BLL_ARRIVALS_URL : BLL_DEPARTURES_URL

  const res = await fetch(url, {
    next: { revalidate: 120 },
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; DanmarkMonitor/1.0)' },
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) throw new Error(`BLL fetch failed: ${res.status}`)
  const json = await res.json() as RawBoard
  if (!Array.isArray(json.Today) || !Array.isArray(json.Tomorrow)) throw new Error('Invalid BLL board')

  // Both arrival and departure rows carry a local "DD-MM-YYYY HHmm".
  // If absent, anchor the named day buckets to the feed's own snapshot.
  const cached = json.CacheTime?.match(/^\/Date\((\d+)\)\/$/)
  const snapshot = cached ? Number(cached[1]) : Date.parse(res.headers.get('date') ?? '')
  const todayDate = danishTime(Number.isFinite(snapshot) ? snapshot : Date.now()).slice(0, 10)
  const tomorrowDate = new Date(Date.parse(todayDate) + 86_400_000).toISOString().slice(0, 10)
  const mapFlight = (f: RawFlight, bucketDate: string): BoardFlight => {
    if (typeof f?.ScheduledTime !== 'string' || !CLOCK.test(f.ScheduledTime)) {
      throw new Error('Invalid BLL scheduled time')
    }
    const expected = typeof f.EstimatedTime === 'string' && CLOCK.test(f.EstimatedTime) ? f.EstimatedTime : f.ScheduledTime
    const otherEnd = direction === 'A' ? f.DepartureAirport : f.ArrivalAirport
    const city = (otherEnd?.Name ?? '').trim()
    const flightNo = (f.AdministratingFlightCode?.Code ?? '').trim()
    const codes = [
      ...(Array.isArray(f.OtherFlightCodes) ? f.OtherFlightCodes.map(c => c?.Code) : []),
      ...(Array.isArray(f.Flights) ? f.Flights.map(c => c?.FlightCode) : []),
    ]
    const aliases = new Set(codes.filter(code => typeof code === 'string').map(code => code.trim()))
    aliases.delete('')
    aliases.delete(flightNo)
    const sourceCode = typeof otherEnd?.Code === 'string' ? otherEnd.Code.trim().toUpperCase() : ''
    const date = f.ScheduledDepartureTime?.match(/^(\d{2})-(\d{2})-(\d{4})\b/)
    const scheduledDate = date ? `${date[3]}-${date[2]}-${date[1]}` : bucketDate
    if (new Date(scheduledDate).toISOString().slice(0, 10) !== scheduledDate) throw new Error('Invalid BLL date')
    const status = [f.StatusComment, f.Status].find(s => typeof s === 'string' && /\p{L}/u.test(s))
    return {
      flightNo,
      flightAliases: aliases.size ? [...aliases] : undefined,
      otherIata: sourceCode || BLL_DESTINATIONS[city.toUpperCase()],
      airline: (f.AdministratingFlightCode?.Airline?.Name ?? '').trim(),
      city,
      scheduledDate,
      scheduled: f.ScheduledTime,
      expected,
      // Normalized comparison, not raw string inequality — an upstream that
      // reformats an identical time must not read as delayed.
      delayed: isDelayed(f.ScheduledTime, expected),
      status: typeof status === 'string' ? status.trim() : '',
    }
  }

  // Times are bare "HH:MM", so Today and Tomorrow sort within their own day
  // and concatenate in day order — a cross-day sort would float tomorrow's
  // early-morning flights above today's evening ones. Including Tomorrow
  // keeps the board populated near midnight.
  const byScheduled = (a: BoardFlight, b: BoardFlight) =>
    (parseBoardTime(a.scheduled) ?? 0) - (parseBoardTime(b.scheduled) ?? 0)
  const today = json.Today.map(f => mapFlight(f, todayDate)).sort(byScheduled)
  const tomorrow = json.Tomorrow.map(f => mapFlight(f, tomorrowDate)).sort(byScheduled)
  return [...today, ...tomorrow].slice(0, 40)
}
