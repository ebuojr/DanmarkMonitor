import type { Feature } from 'geojson'
import type { FocusTarget } from '@/components/map/DenmarkMap'
import type { Vehicle } from '@/lib/types/transport'

type VehicleTarget = Extract<FocusTarget, { kind: 'vehicle' }>
type EnergyTarget = Extract<FocusTarget, { kind: 'turbine' | 'solar' }>

function validPosition(lon: number, lat: number) {
  return Number.isFinite(lon) && Math.abs(lon) <= 180 && Number.isFinite(lat) && Math.abs(lat) <= 90
}

function normalize(text: string) {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ø', 'o').replaceAll('æ', 'ae')
}

function matchesQuery(query: string) {
  const words = normalize(query).split(/\s+/).filter(Boolean)
  return (text: string) => {
    if (!words.length) return true
    const value = normalize(text)
    return words.every(word => value.includes(word))
  }
}

/** `aliases` adds the names that the English page shows, so both can be found. */
export function vehicleResults(vehicles: Vehicle[], { query, type, limit }: { query: string; type: string; limit: number },
  aliases: (name: string) => string = name => name) {
  const matches = matchesQuery(query)
  const filtered = vehicles.filter(v =>
    v.jid?.trim() && validPosition(v.lon, v.lat) && (!type || v.type === type) && matches([v.name, aliases(v.name), v.destination, aliases(v.destination)].join(' ')))
  const targets = filtered.slice(0, limit).map(({ jid, lon, lat, name, type, destination }): VehicleTarget =>
    ({ kind: 'vehicle', jid, lon, lat, name, type, destination }))
  return { targets, total: filtered.length }
}

export function energySites(kind: EnergyTarget['kind'], features: Feature[], query: string, aliases: (name: string) => string = name => name) {
  const matches = matchesQuery(query)
  const sites: EnergyTarget[] = []
  for (const { geometry, properties } of features) {
    if (geometry?.type !== 'Point' || !properties) continue
    const [lon, lat] = geometry.coordinates
    const { name, capacity_mw, year, turbines } = properties
    if (!validPosition(lon, lat) || typeof name !== 'string' || !name.trim() || !matches(name + ' ' + aliases(name)) ||
        !Number.isFinite(capacity_mw) || capacity_mw < 0) continue
    if (kind === 'solar') {
      sites.push({ kind, lon, lat, props: { name, capacity_mw, year: Number.isInteger(year) ? year : null } })
    } else if (Number.isInteger(year) && Number.isInteger(turbines) && turbines >= 0) {
      sites.push({ kind, lon, lat, props: { name, capacity_mw, year, turbines } })
    }
  }
  return sites
}
