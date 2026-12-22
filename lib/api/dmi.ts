import type { WeatherData, WeatherStation, WeatherWarning, WarningSeverity } from '@/lib/types/weather'
import { cacheFeed } from '@/lib/api/feed-cache'

const BASE_URL = 'https://opendataapi.dmi.dk/v2/metObs/collections'
const DENMARK_BBOX = '7,54,16,58'
const WARNINGS_URL = 'https://www.dmi.dk/dmidk_byvejrWS/rest/json/Danmark/DK/WarningOverview'

interface DmiFeature {
  geometry: { type: 'Point'; coordinates: [number, number] }
  properties: { stationId: string; parameterId: string; observed: string; value: number }
}

async function fetchDmi(url: string) {
  const res = await fetch(url, {
    cache: 'no-store', signal: AbortSignal.timeout(5000), headers: { Accept: 'application/json' },
  })
  if (!res.ok) throw new Error(`DMI fetch failed: ${res.status}`)
  return res.json()
}

// Station records have historical versions, so ask which are active now.
const fetchStationNames = cacheFeed(86_400, async () => {
  const query = new URLSearchParams({
    bbox: DENMARK_BBOX, status: 'Active', datetime: new Date().toISOString(), limit: '1000',
  })
  const { features } = await fetchDmi(`${BASE_URL}/station/items?${query}`)
  const names = new Map<string, string>()
  for (const { properties } of features) {
    if (properties?.stationId && typeof properties.name === 'string') {
      names.set(properties.stationId, properties.name.trim())
    }
  }
  if (!names.size) throw new Error('DMI: station metadata unavailable')
  return names
})

async function measurements(parameterId: string): Promise<Map<string, DmiFeature>> {
  const query = new URLSearchParams({ parameterId, period: 'latest-hour', bbox: DENMARK_BBOX, limit: '1000' })
  const { features } = await fetchDmi(`${BASE_URL}/observation/items?${query}`)
  const latest = new Map<string, DmiFeature>()
  const now = Date.now()
  for (const feature of features as DmiFeature[]) {
    const p = feature?.properties
    if (!p?.stationId || p.parameterId !== parameterId || !Number.isFinite(p.value)) continue
    const [lon, lat] = feature.geometry?.coordinates ?? []
    if (!(Number.isFinite(lon) && lon >= 7 && lon <= 16 && Number.isFinite(lat) && lat >= 54 && lat <= 58)) continue
    const at = Date.parse(p.observed)
    if (!Number.isFinite(at) || now - at > 30 * 60_000 || at > now + 60_000) continue
    const previous = latest.get(p.stationId)
    if (!previous || at > Date.parse(previous.properties.observed)) latest.set(p.stationId, feature)
  }
  if (!latest.size) throw new Error(`DMI: no recent ${parameterId} observations`)
  return latest
}

const fetchObservations = cacheFeed(300, async () => {
  const [temperature, wind, humidity, names] = await Promise.allSettled([
    measurements('temp_dry'), measurements('wind_speed'), measurements('humidity'), fetchStationNames(),
  ])
  if (temperature.status === 'rejected') throw temperature.reason
  const stations: WeatherStation[] = []
  for (const [stationId, feature] of temperature.value) {
    const [lon, lat] = feature.geometry.coordinates
    stations.push({
      stationId, lon, lat,
      name: (names.status === 'fulfilled' && names.value.get(stationId)) || stationId,
      temperature: feature.properties.value,
      observedAt: feature.properties.observed,
      windSpeed: wind.status === 'fulfilled' ? wind.value.get(stationId)?.properties.value : undefined,
      humidity: humidity.status === 'fulfilled' ? humidity.value.get(stationId)?.properties.value : undefined,
    })
  }
  const partial = [wind, humidity, names].some((r) => r.status === 'rejected')
  return { stations, partial }
})

interface RawWarning {
  warningText?: string | null
  warningTitle?: string | null
  area?: string | null
  category?: string | number | null
  validFromText?: string | null
  validToText?: string | null
  additionalText?: string | null
}

function categoryToSeverity(category: RawWarning['category']): WarningSeverity {
  const n = Number(category)
  if (n >= 4) return 'extreme'
  if (n === 3) return 'severe'
  if (n === 2) return 'moderate'
  return 'minor'
}

export function parseWarnings(data: { warnings?: RawWarning[] | null; maxCategory?: number | null }): WeatherWarning[] {
  // WarningOverview's normal quiet response has null warnings AND maxCategory.
  // Never interpret an unknown response or a positive category as an all-clear.
  if (data.warnings === null && data.maxCategory === null) return []
  if (!Array.isArray(data.warnings) || (!data.warnings.length && data.maxCategory)) {
    throw new Error('DMI: unexpected warning overview')
  }
  return data.warnings.map((w, index) => {
    const event = w.warningText?.trim() || w.warningTitle?.trim()
    if (!event) throw new Error('DMI: missing warning title')
    return {
      id: `${event}-${w.area ?? ''}-${index}`,
      severity: categoryToSeverity(w.category),
      event,
      area: w.area?.trim() ?? '',
      description: w.additionalText?.replace(/\s+/g, ' ').trim() ?? '',
      onset: w.validFromText?.trim() ?? '',
      expires: w.validToText?.trim() ?? '',
    }
  })
}

// Keep the successful check time with the result, even when the response
// contains zero warnings. Station observation time is a different clock.
const fetchWarnings = cacheFeed(120, async () => ({
  items: parseWarnings(await fetchDmi(WARNINGS_URL)),
  checkedAt: new Date().toISOString(),
}))

export async function fetchWeatherData(): Promise<WeatherData> {
  const [obs, warnings] = await Promise.allSettled([fetchObservations(), fetchWarnings()])
  if (obs.status === 'rejected' && warnings.status === 'rejected') throw obs.reason
  const stations = obs.status === 'fulfilled' ? obs.value.stations : []
  return {
    stations,
    warnings: warnings.status === 'fulfilled' ? warnings.value.items : [],
    warningsCheckedAt: warnings.status === 'fulfilled' ? warnings.value.checkedAt : undefined,
    stationsAvailable: obs.status === 'fulfilled',
    warningsAvailable: warnings.status === 'fulfilled',
    partial: obs.status === 'rejected' || obs.value.partial || warnings.status === 'rejected',
    updatedAt: stations.length
      ? new Date(Math.max(...stations.map((s) => Date.parse(s.observedAt!)))).toISOString()
      : new Date().toISOString(),
  }
}
