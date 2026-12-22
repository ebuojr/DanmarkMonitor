import { NextResponse } from 'next/server'
import { fetchLiveAircraft } from '@/lib/api/adsb'

export async function GET() {
  const updatedAt = new Date().toISOString()

  try {
    const data = await fetchLiveAircraft()
    return NextResponse.json({ data, updatedAt: data.updatedAt })
  } catch (error) {
    console.error('[api/flights]', error)
    return NextResponse.json(
      { data: null, error: 'Upstream fetch failed', updatedAt },
      { status: 502 }
    )
  }
}
