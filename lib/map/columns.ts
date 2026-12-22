/** A MapLibre style expression. The library does not export its own type. */
export type Expression = [string, ...unknown[]]

// Metres covered by one screen pixel at zoom 0 (512px tiles), at 56° north.
const METRES = 43770

/**
 * A column height in screen pixels. MapLibre wants metres, and metres per
 * pixel halve with every zoom level. An exponential curve with base 0.5
 * between two exact stops follows that at all zooms in between.
 */
export function columnHeight(share: Expression, tallest: number, extra = 0): Expression {
  const at = (zoom: number): Expression =>
    ['*', ['+', ['*', share, tallest], extra], METRES / 2 ** zoom]
  return ['interpolate', ['exponential', 0.5], ['zoom'], 0, at(0), 16, at(16)]
}

type Ring = GeoJSON.Position[]
function measure(ring: Ring) {
  let area = 0, x = 0, y = 0
  for (let i = 0; i < ring.length - 1; i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[i + 1]
    const cross = ax * by - bx * ay
    area += cross
    x += (ax + bx) * cross
    y += (ay + by) * cross
  }
  return { size: Math.abs(area), point: [x / (3 * area), y / (3 * area)] as [number, number] }
}

/** One label position per municipality, in the middle of its largest landmass. */
export function labelPoints(shapes: GeoJSON.FeatureCollection) {
  return shapes.features.flatMap(({ geometry, properties }) => {
    const polygons = geometry.type === 'MultiPolygon' ? geometry.coordinates
      : geometry.type === 'Polygon' ? [geometry.coordinates] : []
    const largest = polygons.map(rings => measure(rings[0])).sort((a, b) => b.size - a.size)[0]
    return largest ? [{ code: String(properties?.code), name: String(properties?.name), point: largest.point }] : []
  })
}
