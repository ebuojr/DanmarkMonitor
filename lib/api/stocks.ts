import type { Stock } from '@/lib/types/stocks'
import { cacheFeed } from '@/lib/api/feed-cache'

const SYMBOLS = ['^OMXC25', 'NOVO-B.CO', 'MAERSK-B.CO', 'DSV.CO', 'ORSTED.CO', 'CARL-B.CO']

const DISPLAY_NAMES: Record<string, string> = {
  '^OMXC25':    'OMXC25',
  'NOVO-B.CO':  'Novo Nordisk',
  'MAERSK-B.CO':'Mærsk',
  'DSV.CO':     'DSV',
  'ORSTED.CO':  'Ørsted',
  'CARL-B.CO':  'Carlsberg',
}

interface ChartMeta {
  regularMarketTime?: number
  regularMarketPrice?: number
  previousClose?: number
  chartPreviousClose?: number
  currency?: string
  shortName?: string
  symbol?: string
}

// A five-day chart's chartPreviousClose can be the close before the whole
// period. Restrict the comparison to the most recent trading session.
export function readQuote(symbol: string, meta: ChartMeta): Stock | null {
  const price = meta.regularMarketPrice
  const previous = meta.previousClose ?? meta.chartPreviousClose
  const asOf = (meta.regularMarketTime ?? 0) * 1000
  if (price == null || !Number.isFinite(price) || price <= 0 ||
      previous == null || !Number.isFinite(previous) || previous <= 0 ||
      !Number.isFinite(asOf) || asOf <= 0 || asOf > Date.now() + 60_000) return null
  return {
    symbol,
    name: DISPLAY_NAMES[symbol] ?? meta.shortName ?? symbol,
    price,
    change: price - previous,
    changePercent: (price - previous) / previous * 100,
    currency: meta.currency ?? 'DKK',
    asOf: new Date(asOf).toISOString(),
  }
}

async function fetchSymbol(symbol: string): Promise<Stock | null> {
  try {
    const url = `https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=15m&range=1d`
    const res = await fetch(url, {
      next: { revalidate: 30 },
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept': 'application/json',
        'Accept-Language': 'da-DK,da;q=0.9,en;q=0.8',
        'Referer': 'https://finance.yahoo.com/',
      },
      signal: AbortSignal.timeout(8000),
    })

    if (!res.ok) return null

    const json = await res.json() as { chart?: { result?: { meta: ChartMeta }[] } }
    const meta = json.chart?.result?.[0]?.meta
    return meta ? readQuote(symbol, meta) : null
  } catch {
    return null
  }
}

export const fetchDanishStocks = cacheFeed(120, async () => {
  const results = await Promise.all(SYMBOLS.map(fetchSymbol))
  const stocks = results.filter((s): s is Stock => s !== null)
  if (!stocks.length) throw new Error('No market quotes')
  return { stocks, partial: stocks.length < SYMBOLS.length, updatedAt: new Date().toISOString() }
})
