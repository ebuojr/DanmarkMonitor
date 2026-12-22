import { NextResponse } from 'next/server'
import { fetchNews } from '@/lib/api/wallnot'

export async function GET() {
  const updatedAt = new Date().toISOString()
  try {
    const data = await fetchNews()
    return NextResponse.json({ data, updatedAt: data.updatedAt })
  } catch (error) {
    console.error('[api/news]', error)
    return NextResponse.json(
      { data: null, error: 'Upstream fetch failed', stale: false, updatedAt },
      { status: 502 }
    )
  }
}
