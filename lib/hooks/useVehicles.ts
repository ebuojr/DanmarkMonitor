import useSWR from 'swr'
import type { VehicleResponse } from '@/lib/types/transport'
import { fetcher } from './fetcher'

interface Bbox { minLon: number; maxLon: number; minLat: number; maxLat: number }

// Viewport bboxes are snapped OUTWARD to this grid before they reach the SWR
// key. Raw map bounds change on every pixel of pan, so an unquantized key
// (the old `.toFixed(4)`, ~11 m) minted a fresh request per drag — which
// restarted the map's position tween each time and made `dedupingInterval`
// dead code, since the key never repeated. 0.05° ≈ 5.5 km: small pans now
// reuse the same key (free, cached), and snapping outward guarantees the
// query area still covers the visible viewport.
const BBOX_GRID = 0.05

function quantize(bbox: Bbox): Bbox {
  return {
    minLon: Math.floor(bbox.minLon / BBOX_GRID) * BBOX_GRID,
    maxLon: Math.ceil(bbox.maxLon / BBOX_GRID) * BBOX_GRID,
    minLat: Math.floor(bbox.minLat / BBOX_GRID) * BBOX_GRID,
    maxLat: Math.ceil(bbox.maxLat / BBOX_GRID) * BBOX_GRID,
  }
}

export function useVehicles(bbox?: Bbox, enabled = true) {
  const q = bbox && quantize(bbox)
  const params = q
    ? `?minLon=${q.minLon.toFixed(2)}&maxLon=${q.maxLon.toFixed(2)}&minLat=${q.minLat.toFixed(2)}&maxLat=${q.maxLat.toFixed(2)}`
    : ''
  return useSWR<VehicleResponse>(enabled ? `/api/transport/vehicles${params}` : null, fetcher, {
    refreshInterval: 30_000,
    revalidateOnFocus: true,
    dedupingInterval: 25_000,
    // Without this, a bbox change blanks `data` until the new fetch lands —
    // the map effect then feeds the animator an empty snapshot and EVERY dot
    // disappears mid-pan, then pops back in. Keep the last snapshot on screen
    // and let the next one tween in from it.
    keepPreviousData: true,
  })
}
