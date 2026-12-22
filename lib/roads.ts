import type { Locale } from './i18n/locale'
import type { RoadEvent, RoadFeature, RoadKey } from './types/roadtraffic'

// A selected incident can move, change description or disappear between polls.
// Always resolve the selection against the same snapshot used for the map.
export function selectedIncident(features: RoadFeature[] | undefined, key: RoadKey) {
  return features?.find(({ properties: p }) => p.featureId === key.featureId && p.category === key.category)
}

export function roadLocation(event: Pick<RoadEvent, 'title' | 'header' | 'kommune'>, locale: Locale = 'da') {
  // Many events share a generic title. Vejdirektoratet appends the affected
  // road to the header, so lead with that part when it is available.
  const title = event.title?.trim() ?? ''
  const header = event.header?.trim() ?? ''
  const road = title && header.startsWith(title) ? header.slice(title.length).replace(/^\s*[-–]\s*/, '') : header
  return road || event.kommune || title || (locale === 'en' ? 'Traffic incident' : 'Trafikhændelse')
}
