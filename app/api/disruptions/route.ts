import { NextResponse } from 'next/server'
import { fetchDisruptions } from '@/lib/api/hafas'
import { cacheFeed } from '@/lib/api/feed-cache'

const getMessages = cacheFeed(120, async () => ({
  data: await fetchDisruptions(),
  updatedAt: new Date().toISOString(),
}))

export async function GET() {
  try {
    return NextResponse.json(await getMessages())
  } catch {
    return NextResponse.json(
      { data: null, error: 'Upstream fetch failed', updatedAt: new Date().toISOString() },
      { status: 502 }
    )
  }
}
