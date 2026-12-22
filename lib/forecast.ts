import type { Locale } from './i18n/locale'
import type { WeatherStation, WeatherResponse } from './types/weather'

// Ordered by priority when two labels would occupy the same space on the map.
// Coordinates are city centres. Station observations are located separately.
export const CITIES = [
  { name: 'København', lat: 55.676, lon: 12.569, zone: 'dk2' },
  { name: 'Aarhus', lat: 56.162, lon: 10.204, zone: 'dk1' },
  { name: 'Aalborg', lat: 57.048, lon: 9.917, zone: 'dk1' },
  { name: 'Odense', lat: 55.396, lon: 10.388, zone: 'dk1' },
  { name: 'Esbjerg', lat: 55.467, lon: 8.452, zone: 'dk1' },
  { name: 'Rønne', lat: 55.100, lon: 14.702, zone: 'dk2' },
  { name: 'Herning', lat: 56.137, lon: 8.974, zone: 'dk1' },
  { name: 'Sønderborg', lat: 54.91, lon: 9.79, zone: 'dk1' },
  { name: 'Skagen', lat: 57.72, lon: 10.59, zone: 'dk1' },
  { name: 'Nykøbing F.', lat: 54.77, lon: 11.87, zone: 'dk2' },
  { name: 'Thisted', lat: 56.956, lon: 8.694, zone: 'dk1' },
  { name: 'Slagelse', lat: 55.402, lon: 11.355, zone: 'dk2' },
] as const

export type City = (typeof CITIES)[number]

export interface ForecastHour {
  time: string
  temperature: number
  wind: number | null
  rain: number | null
  symbol: string
}

export interface CityForecast {
  city: string
  issued: string
  hours: ForecastHour[]
}

export interface ForecastResponse {
  data: CityForecast[]
  partial: boolean
}

/** The DMI warning service and the client each cache for two minutes.
 * Allow one extra minute for transport and clock drift, then fail closed. */
export function hasFreshWarnings(response: WeatherResponse | undefined, now: number, online: boolean) {
  const data = response?.data
  if (!online || response?.stale || response?.error || data?.warningsAvailable !== true || !data.warningsCheckedAt) return false
  const age = now - Date.parse(data.warningsCheckedAt)
  return age >= -60_000 && age < 5 * 60_000
}

export function nearestObservation(city: City, stations: WeatherStation[]) {
  // A distant station should never stand in for local weather (especially Bornholm).
  let radius = 30
  let nearest: WeatherStation | undefined
  for (const station of stations) {
    if (!Number.isFinite(station.temperature)) continue
    const distance = Math.hypot(
      (station.lat - city.lat) * 111.2,
      (station.lon - city.lon) * 111.2 * Math.cos(city.lat * Math.PI / 180)
    )
    if (distance < radius) {
      nearest = station
      radius = distance
    }
  }
  return nearest
}

export function currentHour(forecast: CityForecast | undefined, now: number) {
  return forecast?.hours.find(h => {
    const age = now - Date.parse(h.time)
    return age >= 0 && age < 3_600_000
  })
}

export function describeWeather(symbol: string, locale: Locale = 'da') {
  const [condition, phase] = symbol.split('_')
  const say = (danish: string, english: string) => locale === 'en' ? english : danish
  if (condition.includes('thunder')) return say('Torden', 'Thunder')
  if (condition.includes('sleet')) return say('Slud', 'Sleet')
  if (condition.includes('snow')) return say('Sne', 'Snow')
  if (condition.includes('rainshowers')) return say('Regnbyger', 'Rain showers')
  if (condition.includes('rain')) return say('Regn', 'Rain')
  if (condition === 'fog') return say('Tåge', 'Fog')
  if (condition === 'partlycloudy') return say('Delvist skyet', 'Partly cloudy')
  if (condition === 'cloudy') return say('Skyet', 'Cloudy')
  if (condition === 'fair') return say('Let skyet', 'Mostly clear')
  if (condition === 'clearsky') return phase === 'night' ? say('Klart', 'Clear') : say('Solrigt', 'Sunny')
  return ''
}

interface MetEntry {
  time: string
  data?: {
    instant?: { details?: { air_temperature?: number; wind_speed?: number } }
    next_1_hours?: { summary?: { symbol_code?: string }; details?: { precipitation_amount?: number } }
  }
}

export function readForecast(city: City, payload: { properties?: {
  meta?: { updated_at?: string }
  timeseries?: MetEntry[]
} }, now: number): CityForecast {
  const issued = payload?.properties?.meta?.updated_at
  const entries = payload?.properties?.timeseries
  if (!issued || !Number.isFinite(Date.parse(issued)) || !Array.isArray(entries) ||
      now - Date.parse(issued) > 6 * 3_600_000 || Date.parse(issued) > now + 60_000) {
    throw new Error('Invalid forecast')
  }
  const hours: ForecastHour[] = []
  for (const entry of entries) {
    const instant = entry?.data?.instant?.details
    const next = entry?.data?.next_1_hours
    const temperature = instant?.air_temperature
    const time = Date.parse(entry?.time)
    if (!Number.isFinite(time) || time <= now - 3_600_000 || time > now + 86_400_000 ||
        typeof temperature !== 'number' || !Number.isFinite(temperature)) continue
    const wind = instant?.wind_speed
    const rain = next?.details?.precipitation_amount
    const symbol = next?.summary?.symbol_code
    hours.push({
      time: entry.time,
      temperature,
      wind: wind != null && Number.isFinite(wind) ? wind : null,
      rain: rain != null && Number.isFinite(rain) ? rain : null,
      symbol: typeof symbol === 'string' ? symbol : '',
    })
  }
  if (!hours.length) throw new Error('No upcoming hourly data')
  return { city: city.name, issued, hours }
}
