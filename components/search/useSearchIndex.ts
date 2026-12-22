'use client'

import { useMemo } from 'react'
import { areaName, country, isEmissionsQuery, metrics, statisticResults } from '@/lib/statistics'
import type { StatSelection } from '@/lib/types/statistics'
import { CITIES } from '@/lib/forecast'
import { AIRPORTS } from '@/lib/flightNavigation'
import { roadLocation } from '@/lib/roads'
import useSWR from 'swr'
import { useFlightTracking } from '@/lib/hooks/useFlightTracking'
import { useRoadTraffic } from '@/lib/hooks/useRoadTraffic'
import { useShips } from '@/lib/hooks/useShips'
import { shipType } from '@/lib/ships'
import { useNews } from '@/lib/hooks/useNews'
import { fetcher } from '@/lib/hooks/fetcher'
import { WIND_TURBINES_GEOJSON } from '@/lib/data/wind-turbines'
import { SOLAR_PARKS_GEOJSON } from '@/lib/data/solar-parks'
import type { VehicleResponse } from '@/lib/types/transport'
import type { FocusTarget } from '@/components/map/DenmarkMap'

export type SearchGroup = 'statistics' | 'cities' | 'transport' | 'flights' | 'ships' | 'energy' | 'roadtraffic' | 'airports' | 'news'

export const GROUP_LABEL: Record<SearchGroup, string> = {
  cities: 'Byer',
  statistics: 'Danmark i tal',
  transport: 'Transport',
  flights: 'Fly',
  ships: 'Skibe',
  energy: 'Energi',
  roadtraffic: 'Vejhændelser',
  airports: 'Lufthavne',
  news: 'Nyheder',
}

export interface SearchResult {
  group: SearchGroup
  id: string
  primary: string
  secondary?: string
  statistic?: StatSelection
  emissions?: boolean
  /** A point or route that can be shown by DenmarkMapHandle.focus(). */
  target?: FocusTarget
  /** Present only for news — opened in a new tab instead of focusing the map. */
  link?: string
}

const MAX_PER_GROUP = 8
const MAX_EMPTY_QUERY = 5

function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replaceAll('ø', 'o').replaceAll('æ', 'ae')
}

function matches(query: string, ...fields: (string | undefined)[]): boolean {
  if (!query) return true
  const q = normalize(query)
  return fields.some((f) => f && normalize(f).includes(q))
}

/**
 * Assembles the search corpus from data the client already holds — no new
 * endpoints. Flights/road traffic/news reuse the same SWR hooks (and keys)
 * the map uses, so opening the modal shares their cache — no new polling
 * loop. Vehicles are the one exception: the map's `useVehicles(bbox)` is
 * viewport-scoped, a different SWR key than an unbounded fetch — so this
 * subscribes to the unbounded `/api/transport/vehicles` key directly via SWR
 * (same fetcher, same key shape as `useVehicles(undefined)`) but with
 * `refreshInterval: 0` — a one-shot fetch on mount, no interval of its own.
 * When the map happens to be at a low zoom (also on the unbounded key), this
 * shares that exact subscription/cache for free; otherwise it fetches once
 * and never again while the modal is open.
 */
export function useSearchIndex(query: string) {
  const { live: flightsData } = useFlightTracking()
  const roads = useRoadTraffic()
  const roadTrafficData = roads.error ? undefined : roads.data
  const { ships, live: liveShips } = useShips(true, 60_000)
  const { data: newsData } = useNews()
  const { data: vehiclesData } = useSWR<VehicleResponse>('/api/transport/vehicles', fetcher, {
    refreshInterval: 0,
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
  })

  return useMemo(() => {
    const groups: Record<SearchGroup, SearchResult[]> = {
      cities: [],
      statistics: [],
      transport: [],
      flights: [],
      ships: [],
      energy: [],
      roadtraffic: [],
      airports: [],
      news: [],
    }
    const cap = query ? MAX_PER_GROUP : MAX_EMPTY_QUERY
    const vehicles = vehiclesData?.data?.vehicles ?? []

    for (const city of CITIES) {
      if (groups.cities.length >= cap) break
      if (!matches(query, city.name, city.name === 'København' ? 'Copenhagen Koebenhavn' : undefined)) continue
      groups.cities.push({ group: 'cities', id: city.name, primary: city.name,
        target: { kind: 'point', lon: city.lon, lat: city.lat, zoom: 10 } })
    }

    if (isEmissionsQuery(query)) groups.statistics.push({
      group: 'statistics', id: 'emissions', primary: 'Udledning af drivhusgasser',
      secondary: 'Hele Danmark · Klima og miljø', emissions: true,
    })
    const stats = statisticResults(query || 'statistik', 'population', query ? cap : 3)
    for (const statistic of stats) {
      const { metric, code } = statistic
      groups.statistics.push({
        group: 'statistics', id: code + metric, statistic,
        primary: code === country ? metrics[metric].label : areaName(code) + ' Kommune',
        secondary: (code === country ? 'Hele landet' : metrics[metric].label) + ' · Danmarks Statistik',
      })
    }

    for (const v of vehicles) {
      if (groups.transport.length >= cap) break
      if (!matches(query, v.name, v.destination)) continue
      groups.transport.push({
        group: 'transport',
        id: v.jid,
        primary: v.name,
        secondary: v.destination || undefined,
        target: { kind: 'vehicle', jid: v.jid, lon: v.lon, lat: v.lat, name: v.name, type: v.type, destination: v.destination },
      })
    }

    for (const a of flightsData?.aircraft ?? []) {
      if (groups.flights.length >= cap) break
      const route = a.routeMismatch ? null : a.route
      if (!matches(query, a.callsign, route?.airline, route?.origin.name, route?.origin.iata, route?.destination.name, route?.destination.iata)) continue
      const routeLabel = route && route.origin.iata && route.destination.iata
        ? `Typisk ${route.origin.iata} → ${route.destination.iata}`
        : undefined
      groups.flights.push({
        group: 'flights',
        id: a.id,
        primary: a.callsign || 'Ukendt kaldesignal',
        secondary: [route?.airline, routeLabel].filter(Boolean).join(' · ') || undefined,
        target: { kind: 'flight', id: a.id, lon: a.lon, lat: a.lat },
      })
    }

    // Too many to suggest before anything is typed.
    if (query.trim().length > 1) for (const s of ships) {
      if (groups.ships.length >= cap) break
      if (!matches(query, s.name)) continue
      groups.ships.push({
        group: 'ships', id: String(s.id), primary: s.name, secondary: shipType(s.type).label + (liveShips ? ' · Open Waters AIS, AISHub m.fl.' : ' · Optagelse · Søfartsstyrelsen'),
        target: { kind: 'ship', id: s.id, lon: s.lon, lat: s.lat },
      })
    }

    for (const f of WIND_TURBINES_GEOJSON.features) {
      if (groups.energy.length >= cap) break
      if (f.geometry.type !== 'Point') continue
      const p = f.properties as { name: string; capacity_mw: number; turbines: number; year: number }
      if (!matches(query, p.name)) continue
      const [lon, lat] = f.geometry.coordinates as [number, number]
      groups.energy.push({
        group: 'energy',
        id: p.name,
        primary: p.name,
        secondary: `Vindmøllepark · ${p.capacity_mw} MW · ${p.turbines} møller · ${p.year}`,
        target: { kind: 'turbine', lon, lat, props: p },
      })
    }

    for (const f of SOLAR_PARKS_GEOJSON.features) {
      if (groups.energy.length >= cap) break
      if (f.geometry.type !== 'Point') continue
      const p = f.properties as { name: string; capacity_mw: number; year: number | null }
      if (!matches(query, p.name)) continue
      const [lon, lat] = f.geometry.coordinates as [number, number]
      groups.energy.push({
        group: 'energy',
        id: p.name,
        primary: p.name,
        secondary: `Solcellepark · ${p.capacity_mw} MW${p.year ? ` · ${p.year}` : ''}`,
        target: { kind: 'solar', lon, lat, props: p },
      })
    }

    for (const f of roadTrafficData?.data?.features ?? []) {
      if (groups.roadtraffic.length >= cap) break
      const { category, featureId, title, header, kommune, direction } = f.properties
      if (!matches(query, title, header, kommune, direction)) continue
      const [lon, lat] = f.geometry.coordinates
      groups.roadtraffic.push({
        group: 'roadtraffic',
        id: `${category}-${featureId}`,
        primary: roadLocation(f.properties),
        secondary: title || kommune || undefined,
        target: { kind: 'road', lon, lat, props: { category, featureId } },
      })
    }

    for (const code of Object.keys(AIRPORTS) as (keyof typeof AIRPORTS)[]) {
      const a = AIRPORTS[code]
      if (groups.airports.length >= cap) break
      if (!matches(query, a.name, a.iata)) continue
      groups.airports.push({
        group: 'airports',
        id: a.iata,
        primary: a.name,
        secondary: a.iata,
        target: { kind: 'point', lon: a.lon, lat: a.lat, zoom: 12, label: code },
      })
    }

    for (const article of newsData?.data?.articles ?? []) {
      if (groups.news.length >= cap) break
      if (!matches(query, article.title)) continue
      groups.news.push({
        group: 'news',
        id: article.id,
        primary: article.title,
        secondary: article.source,
        link: article.link,
      })
    }

    return groups
  }, [query, vehiclesData, flightsData, roadTrafficData, newsData, ships, liveShips])
}
