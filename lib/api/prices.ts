import type { PriceData, PricePoint } from '@/lib/types/prices'
import { danishInstant, danishTime } from '@/lib/api/copenhagen'
import { cacheFeed } from '@/lib/api/feed-cache'

const INTERVAL = 15 * 60_000
const BASE_URL = 'https://api.energidataservice.dk/dataset/DayAheadPrices'

interface SpotRecord {
  TimeUTC: string
  PriceArea: string
  DayAheadPriceDKK: number | null
}

function nextDate(day: string): string {
  return new Date(Date.parse(day) + 86_400_000).toISOString().slice(0, 10)
}

export function buildPriceData(records: SpotRecord[], now: number): PriceData {
  const day = danishTime(now).slice(0, 10)
  const start = danishInstant(day + 'T00:00:00')
  const end = danishInstant(nextDate(day) + 'T00:00:00')

  // Keep gaps explicit and index by UTC. Days with a DST change have 92 or
  // 100 quarters, including two distinct local 02:00s in October.
  const series: PricePoint[] = []
  for (let instant = start; instant < end; instant += INTERVAL) {
    series.push({
      hourDK: danishTime(instant), startUTC: new Date(instant).toISOString(),
      dk1: null, dk2: null,
    })
  }
  for (const { TimeUTC, PriceArea, DayAheadPriceDKK } of records) {
    if (PriceArea !== 'DK1' && PriceArea !== 'DK2') continue
    if (DayAheadPriceDKK === null || !Number.isFinite(DayAheadPriceDKK)) continue
    // Energinet omits the Z in UTC columns. DKK/MWh ÷ 10 = øre/kWh.
    const point = series[(Date.parse(TimeUTC + 'Z') - start) / INTERVAL]
    const ore = Math.sign(DayAheadPriceDKK) * Math.round(Math.abs(DayAheadPriceDKK) * 10) / 100
    if (point) point[PriceArea === 'DK1' ? 'dk1' : 'dk2'] = ore
  }
  const hasPrice = (p: PricePoint) => p.dk1 !== null || p.dk2 !== null
  if (!series.some(hasPrice)) throw new Error('No Danish spot prices for today')
  const point = series[Math.floor((now - start) / INTERVAL)]
  const current = hasPrice(point) ? point : null
  return {
    current, series, intervalMinutes: INTERVAL / 60_000,
    isStale: current === null,
    partial: series.some((p) => p.dk1 === null || p.dk2 === null),
    updatedAt: new Date(now).toISOString(),
  }
}

async function loadDay(start: string): Promise<SpotRecord[]> {
  const url = new URL(BASE_URL)
  url.search = new URLSearchParams({
    start, end: nextDate(start), limit: '200',
    filter: JSON.stringify({ PriceArea: ['DK1', 'DK2'] }),
  }).toString()
  const res = await fetch(url, { next: { revalidate: 900 }, signal: AbortSignal.timeout(5000) })
  if (!res.ok) throw new Error(`Energinet prices fetch failed: ${res.status}`)
  const { records } = await res.json()
  if (!Array.isArray(records) || !records.length) throw new Error('Empty spot price feed')
  return records
}

// Energinet rate-limits this dataset. Share one daily query across concurrent
// callers even when the Next fetch cache is bypassed, then select at read time.
let market: { day: string; load: () => Promise<SpotRecord[]> } | undefined

function pricesForDay(day: string) {
  if (market?.day !== day) market = { day, load: cacheFeed(900, () => loadDay(day)) }
  return market.load()
}

export async function fetchElectricityPrices(): Promise<PriceData> {
  const day = danishTime(Date.now()).slice(0, 10)
  const records = await pricesForDay(day)
  const now = Date.now()
  const currentDay = danishTime(now).slice(0, 10)
  // A request sent just before Danish midnight can finish on the next day.
  if (currentDay !== day) return buildPriceData(await pricesForDay(currentDay), Date.now())
  return buildPriceData(records, now)
}
