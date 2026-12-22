import { NextResponse } from 'next/server'
import { CITIES, readForecast, type City, type ForecastResponse } from '@/lib/forecast'

// A fixed set of cities keeps upstream traffic bounded and avoids sending a
// visitor's location to the forecast provider. The Nordic model updates hourly.
async function loadCity(city: City, now: number) {
  const response = await fetch(
    `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${city.lat}&lon=${city.lon}`,
    {
      headers: { 'User-Agent': 'DanmarkMonitor/1.0 (https://github.com/ebuojr/DanmarkMonitor)' },
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(5500),
    }
  )
  if (!response.ok) throw new Error(`MET Norway HTTP ${response.status}`)
  return readForecast(city, await response.json(), now)
}

async function loadForecasts(): Promise<ForecastResponse> {
  const now = Date.now()
  const results = await Promise.allSettled(CITIES.map(city => loadCity(city, now)))
  const data = results.flatMap(result => result.status === 'fulfilled' ? [result.value] : [])
  return { data, partial: data.length !== CITIES.length }
}

// Coalesce cold simultaneous page loads, including in development where Next's
// fetch cache may be bypassed on a hard refresh.
let batch: { until: number; promise: Promise<ForecastResponse> } | undefined

export async function GET() {
  const now = Date.now()
  if (!batch || batch.until <= now) {
    batch = { until: now + 1_800_000, promise: loadForecasts() }
  }
  const result = await batch.promise
  if (!result.data.length) {
    batch = undefined
    return NextResponse.json(result, { status: 502 })
  }
  return NextResponse.json(result, {
    headers: { 'Cache-Control': 'public, max-age=300, s-maxage=900, stale-while-revalidate=300' },
  })
}
