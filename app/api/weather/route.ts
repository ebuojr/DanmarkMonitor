import { NextResponse } from 'next/server'
import { fetchWeatherData } from '@/lib/api/dmi'

export async function GET() {
  const updatedAt = new Date().toISOString()

  try {
    const data = await fetchWeatherData()
    return NextResponse.json({ data, updatedAt }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('[api/weather]', error)
    return NextResponse.json(
      { data: null, error: 'Upstream fetch failed', updatedAt },
      { status: 502 }
    )
  }
}
