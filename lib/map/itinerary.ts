import type { GeoPoint } from '../geo'

// Sample the shortest arc between the airports. This illustrates their
// connection only. A scheduled line is never a measured aircraft track.
export function connectionLine(from: GeoPoint, to: GeoPoint): [number, number][] {
  const rad = Math.PI / 180
  const toVector = ({ lat, lon }: GeoPoint) => [
    Math.cos(lat * rad) * Math.cos(lon * rad),
    Math.cos(lat * rad) * Math.sin(lon * rad),
    Math.sin(lat * rad),
  ]
  const a = toVector(from), b = toVector(to)
  const angle = Math.acos(Math.max(-1, Math.min(1, a.reduce((sum, n, i) => sum + n * b[i], 0))))
  const count = Math.max(2, Math.ceil(angle / rad) * 2)
  const points: [number, number][] = [[from.lon, from.lat]]
  if (angle > 1e-8 && angle < Math.PI - 1e-8) {
    for (let i = 1; i < count; i++) {
      const t = i / count
      const u = Math.sin((1 - t) * angle), v = Math.sin(t * angle)
      const [x, y, z] = a.map((n, k) => u * n + v * b[k])
      points.push([Math.atan2(y, x) / rad, Math.atan2(z, Math.hypot(x, y)) / rad])
    }
  }
  points.push([to.lon, to.lat])
  return points
}
