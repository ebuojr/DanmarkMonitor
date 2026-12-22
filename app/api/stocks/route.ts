import { NextResponse } from 'next/server'
import { fetchDanishStocks } from '@/lib/api/stocks'

export async function GET() {
  const updatedAt = new Date().toISOString()
  try {
    const data = await fetchDanishStocks()
    return NextResponse.json({ data, updatedAt: data.updatedAt })
  } catch (error) {
    console.error('[api/stocks]', error)
    return NextResponse.json(
      { data: null, error: 'Upstream fetch failed', updatedAt },
      { status: 502 }
    )
  }
}
