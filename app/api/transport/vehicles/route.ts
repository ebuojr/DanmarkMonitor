import { NextResponse } from 'next/server'
import { fetchVehiclePositions, type ViewportBbox } from '@/lib/api/hafas'
import type { VehicleData } from '@/lib/types/transport'

// Share the in-flight pair of HAFAS requests for a viewport, including the
// coverage flags. Keep the cache bounded even for arbitrary client bboxes.
const cache = new Map<string, { at: number; request: Promise<VehicleData> }>()
const TTL_MS = 15_000
const MAX_ENTRIES = 50

export async function GET(request: Request) {
  const updatedAt = new Date().toISOString()
  const { searchParams } = new URL(request.url)
  const bounds = ['minLon', 'maxLon', 'minLat', 'maxLat'].map((key) => searchParams.get(key))
  let viewport: ViewportBbox | undefined
  if (bounds.some((bound) => bound !== null)) {
    const [minLon, maxLon, minLat, maxLat] = bounds.map((bound) => bound?.trim() ? Number(bound) : NaN)
    if (!(minLon >= -180 && maxLon <= 180 && minLon < maxLon &&
          minLat >= -90 && maxLat <= 90 && minLat < maxLat)) {
      return NextResponse.json({ data: null, error: 'Invalid viewport', updatedAt }, { status: 400 })
    }
    viewport = { minLon, maxLon, minLat, maxLat }
  }

  const key = viewport ? Object.values(viewport).join(',') : 'dk'
  const now = Date.now()
  let entry = cache.get(key)
  if (!entry || now - entry.at >= TTL_MS) {
    cache.delete(key)
    if (cache.size >= MAX_ENTRIES) {
      const oldest = cache.keys().next().value
      if (oldest !== undefined) cache.delete(oldest)
    }
    entry = { at: now, request: fetchVehiclePositions(viewport) }
    cache.set(key, entry)
  }
  try {
    const data = await entry.request
    return NextResponse.json({ data, updatedAt: data.updatedAt })
  } catch (error) {
    if (cache.get(key) === entry) cache.delete(key)
    console.error('[api/transport/vehicles]', error)
    return NextResponse.json(
      { data: null, error: 'Upstream fetch failed', updatedAt },
      { status: 502 }
    )
  }
}
