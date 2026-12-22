'use client'

import { useMemo } from 'react'
import { areaName, country, isEmissionsQuery, statisticResults } from '@/lib/statistics'
import type { StatSelection } from '@/lib/types/statistics'
import { CITIES } from '@/lib/forecast'
import { AIRPORTS } from '@/lib/flightNavigation'
import { roadLocation } from '@/lib/roads'
import useSWR from 'swr'
import { useFlightTracking } from '@/lib/hooks/useFlightTracking'
import { useRoadTraffic } from '@/lib/hooks/useRoadTraffic'
import { useShips } from '@/lib/hooks/useShips'
import { shipName, shipType } from '@/lib/ships'
import { placeAliases, placeName, roadTitle, siteName, vehicleName } from '@/lib/i18n/source'
import { useDanishSource, useLocale, useText } from '@/components/LocaleProvider'
import { useNews } from '@/lib/hooks/useNews'
import { fetcher } from '@/lib/hooks/fetcher'
import { WIND_TURBINES_GEOJSON } from '@/lib/data/wind-turbines'
import { SOLAR_PARKS_GEOJSON } from '@/lib/data/solar-parks'
import type { VehicleResponse } from '@/lib/types/transport'
import type { FocusTarget } from '@/components/map/DenmarkMap'

export type SearchGroup = 'statistics' | 'cities' | 'transport' | 'flights' | 'ships' | 'energy' | 'roadtraffic' | 'airports' | 'news'

export interface SearchResult {
  group: SearchGroup
  id: string
  primary: string
  secondary?: string
  /** Set on source text that only exists in Danish. */
  lang?: 'da'
  secondaryLang?: 'da'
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
  const locale = useLocale()
  const danish = useDanishSource()
  const text = useText()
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
    const { search: t, statistics: stat, metrics, map, shipTypes } = text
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
      if (!matches(query, placeAliases(city.name), city.name === 'København' ? 'Koebenhavn' : undefined)) continue
      groups.cities.push({ group: 'cities', id: city.name, primary: placeName(city.name, locale),
        target: { kind: 'point', lon: city.lon, lat: city.lat, zoom: 10 } })
    }

    if (isEmissionsQuery(query)) groups.statistics.push({
      group: 'statistics', id: 'emissions', primary: stat.emissions,
      secondary: stat.wholeCountry + ' · ' + stat.environment, emissions: true,
    })
    const stats = statisticResults(query || 'statistik', 'population', query ? cap : 3)
    for (const statistic of stats) {
      const { metric, code } = statistic
      groups.statistics.push({
        group: 'statistics', id: code + metric, statistic,
        primary: code === country ? metrics[metric].label : stat.municipalityName(areaName(code, locale)),
        secondary: (code === country ? stat.country : metrics[metric].label) + ' · ' + stat.agency,
      })
    }

    for (const v of vehicles) {
      if (groups.transport.length >= cap) break
      if (!matches(query, v.name, vehicleName(v.name, 'en'), placeAliases(v.destination))) continue
      groups.transport.push({
        group: 'transport',
        id: v.jid,
        primary: vehicleName(v.name, locale),
        secondary: v.destination || undefined,
        target: { kind: 'vehicle', jid: v.jid, lon: v.lon, lat: v.lat, name: v.name, type: v.type, destination: v.destination },
      })
    }

    for (const a of flightsData?.aircraft ?? []) {
      if (groups.flights.length >= cap) break
      const route = a.routeMismatch ? null : a.route
      if (!matches(query, a.callsign, route?.airline, placeAliases(route?.origin.name), route?.origin.iata, placeAliases(route?.destination.name), route?.destination.iata)) continue
      const routeLabel = route && route.origin.iata && route.destination.iata
        ? text.flights.typical + route.origin.iata + ' → ' + route.destination.iata
        : undefined
      groups.flights.push({
        group: 'flights',
        id: a.id,
        primary: a.callsign || text.flights.unknownCallsign,
        secondary: [route?.airline, routeLabel].filter(Boolean).join(' · ') || undefined,
        target: { kind: 'flight', id: a.id, lon: a.lon, lat: a.lat },
      })
    }

    // Too many to suggest before anything is typed.
    if (query.trim().length > 1) for (const s of ships) {
      if (groups.ships.length >= cap) break
      if (!matches(query, s.name, shipName(s.name, 'en'))) continue
      groups.ships.push({
        group: 'ships', id: String(s.id), primary: shipName(s.name, locale), secondary: shipTypes[shipType(s.type).type] + (liveShips ? t.liveShips : t.recordedShips),
        target: { kind: 'ship', id: s.id, lon: s.lon, lat: s.lat },
      })
    }

    for (const f of WIND_TURBINES_GEOJSON.features) {
      if (groups.energy.length >= cap) break
      if (f.geometry.type !== 'Point') continue
      const p = f.properties as { name: string; capacity_mw: number; turbines: number; year: number }
      if (!matches(query, p.name, siteName(p.name, 'en'))) continue
      const [lon, lat] = f.geometry.coordinates as [number, number]
      groups.energy.push({
        group: 'energy',
        id: p.name,
        primary: siteName(p.name, locale),
        secondary: `${map.windFarm} · ${p.capacity_mw} MW · ${map.turbines(p.turbines)} · ${p.year}`,
        target: { kind: 'turbine', lon, lat, props: p },
      })
    }

    for (const f of SOLAR_PARKS_GEOJSON.features) {
      if (groups.energy.length >= cap) break
      if (f.geometry.type !== 'Point') continue
      const p = f.properties as { name: string; capacity_mw: number; year: number | null }
      if (!matches(query, p.name, siteName(p.name, 'en'))) continue
      const [lon, lat] = f.geometry.coordinates as [number, number]
      groups.energy.push({
        group: 'energy',
        id: p.name,
        primary: siteName(p.name, locale),
        secondary: `${map.solarPark} · ${p.capacity_mw} MW${p.year ? ` · ${p.year}` : ''}`,
        target: { kind: 'solar', lon, lat, props: p },
      })
    }

    for (const f of roadTrafficData?.data?.features ?? []) {
      if (groups.roadtraffic.length >= cap) break
      const { category, featureId, title, header, kommune, direction } = f.properties
      if (!matches(query, title, roadTitle(title, 'en').text, header, placeAliases(kommune), direction)) continue
      const kind = roadTitle(title, locale)
      const [lon, lat] = f.geometry.coordinates
      groups.roadtraffic.push({
        group: 'roadtraffic',
        id: `${category}-${featureId}`,
        primary: roadLocation(f.properties, locale),
        lang: danish,
        secondary: kind.text || kommune || undefined,
        secondaryLang: kind.lang,
        target: { kind: 'road', lon, lat, props: { category, featureId } },
      })
    }

    for (const code of Object.keys(AIRPORTS) as (keyof typeof AIRPORTS)[]) {
      const a = AIRPORTS[code]
      if (groups.airports.length >= cap) break
      if (!matches(query, placeAliases(a.name), a.iata)) continue
      groups.airports.push({
        group: 'airports',
        id: a.iata,
        primary: placeName(a.name, locale),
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
        lang: danish,
        secondary: article.source,
        link: article.link,
      })
    }

    return groups
  }, [query, vehiclesData, flightsData, roadTrafficData, newsData, ships, liveShips, locale, danish, text])
}
