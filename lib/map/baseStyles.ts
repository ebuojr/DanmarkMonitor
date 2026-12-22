import type maplibregl from 'maplibre-gl'
import type { Locale } from '@/lib/i18n/locale'
import type { Expression } from '@/lib/map/columns'

// Basemap styles. Light and dark are OpenFreeMap VECTOR styles (free, no
// key, no registration — fits the repo's no-API-keys rule): unlike the old
// Carto raster tiles they carry railways and the full road hierarchy, which
// is the point of a transport dashboard. Satellite stays ESRI raster
// imagery. If the OpenFreeMap style JSON can't be fetched (offline, outage)
// we fall back to the previous Carto raster tiles — less detail, but a map.

export type MapStyle = 'light' | 'dark' | 'satellite'

// One glyph endpoint for every style (including satellite/fallbacks) so the
// weather symbol layer always uses the same fontstack. If OpenFreeMap is
// fully down the raster fallback still renders — only text labels drop.
const OFM_GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf'
// Same sprite as the OFM vector styles. The satellite/fallback layers use no
// icons themselves, but during a rapid style flip MapLibre can briefly
// resolve icon refs from the incoming style against the current sprite —
// carrying the sprite everywhere silences "image could not be loaded" noise.
const OFM_SPRITE = 'https://tiles.openfreemap.org/sprites/ofm_f384/ofm'
/** The only fontstack guaranteed present across all OpenFreeMap styles. */
export const MAP_FONT = ['Noto Sans Regular']

const STYLE_URLS: Record<'light' | 'dark', string> = {
  // 'bright' over 'positron': the user-visible reason for vector tiles is
  // road/rail/POI detail, and positron is deliberately minimal.
  light: 'https://tiles.openfreemap.org/styles/bright',
  dark: 'https://tiles.openfreemap.org/styles/dark',
}

// OpenFreeMap's stock dark style is near-monochrome: rails rgb(35,35,35) on
// a rgb(12,12,12) background from z13/z16 only, roads #181818. These
// overrides lift roads/rails/water into legibility while keeping the dark
// aesthetic. Keyed by layer id in the upstream style; unknown ids are
// ignored, so upstream renames degrade to "no override", never a crash.
interface LayerOverride {
  minzoom?: number
  paint?: Record<string, unknown>
  /** Full filter replacement (MapLibre expression). */
  filter?: unknown
}

// Both OFM styles exclude brunnel=tunnel from their `transit` layers — and
// the Copenhagen Metro is almost entirely tunnel, so metro (and letbane
// sections in cuttings) never rendered at all. Replacement filters keep the
// class check but drop the tunnel exclusion. (Tile data carries transit
// geometry from ~z13 — earlier than that there is nothing to draw.)
const TRANSIT_FILTER: unknown = [
  'all',
  ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false],
  ['==', ['get', 'class'], 'transit'],
]

type SymbolLayer = Extract<maplibregl.LayerSpecification, { type: 'symbol' }>
type TextSize = NonNullable<SymbolLayer['layout']>['text-size']
const DARK_PLACE_SIZE: Record<string, TextSize> = {
  place_other: 11.5,
  place_suburb: 12,
  place_village: ['interpolate', ['linear'], ['zoom'], 9.6, 12, 13, 14],
  place_town: ['interpolate', ['linear'], ['zoom'], 8, 13, 12, 17],
  place_city: ['interpolate', ['linear'], ['zoom'], 7, 13, 11, 18],
  place_city_large: ['interpolate', ['linear'], ['zoom'], 5, 13, 11, 20],
}

const DARK_OVERRIDES: Record<string, LayerOverride> = {
  // Land/water separation — stock water is 27,27,29 vs 12,12,12 land.
  background: { paint: { 'background-color': '#2c2f32' } },
  water: { paint: { 'fill-color': '#080b10' } },
  'boundary_country_z5-': { paint: { 'line-color': '#555b62', 'line-width': 1, 'line-opacity': .42 } },
  // Stock place names are 10px grey capitals. Sentence case, a clear size
  // hierarchy and a soft halo stay readable on roads and coloured areas.
  place_other: { minzoom: 11.5, paint: { 'text-color': '#b9bfc7' } },
  place_suburb: { minzoom: 10.5, paint: { 'text-color': '#c4c9d0' } },
  place_village: { minzoom: 9.6, paint: { 'text-color': '#d3d7dd' } },
  place_town: { minzoom: 7.7, paint: { 'text-color': '#eceff3' } },
  place_city: { minzoom: 6.7, paint: { 'text-color': '#ffffff' } },
  place_city_large: { paint: { 'text-color': '#ffffff' } },
  // Railways: visible color + hatching, and country-zoom minzoom (rail data
  // exists in the tiles from ~z8) — this is a train-monitoring app.
  railway: { minzoom: 8, paint: { 'line-color': '#565660' } },
  railway_dashline: { minzoom: 8, paint: { 'line-color': '#181820' } },
  railway_minor: { minzoom: 13, paint: { 'line-color': '#565660' } },
  railway_minor_dashline: { minzoom: 13, paint: { 'line-color': '#181820' } },
  // Transit = metro / letbane / tram. The planet tiles carry transit
  // geometry from z11 (verified against the live source, not the schema
  // docs), so the whole city view gets the lines. Slate-purple echoes the
  // app's metro marker color and separates transit from heavy rail's gray
  // at a glance; width scales with zoom (stock was a constant 3px).
  railway_transit: {
    minzoom: 11,
    filter: TRANSIT_FILTER,
    paint: {
      'line-color': '#9a98c4',
      'line-width': ['interpolate', ['exponential', 1.3], ['zoom'], 11, 2, 14, 3.2, 17, 6],
    },
  },
  railway_transit_dashline: {
    minzoom: 11,
    filter: TRANSIT_FILTER,
    paint: {
      'line-color': '#15151d',
      'line-width': ['interpolate', ['exponential', 1.3], ['zoom'], 11, 1, 14, 1.8, 17, 4],
    },
  },
  // Road hierarchy: lift each class a step above the background.
  highway_minor: { paint: { 'line-color': '#3b3e42' } },
  highway_major_inner: { paint: { 'line-color': '#45484e' } },
  highway_major_casing: { paint: { 'line-color': 'rgba(88,88,96,0.8)' } },
  highway_major_subtle: { paint: { 'line-color': '#35353b' } },
  highway_motorway_inner: {
    paint: {
      'line-color': [
        'interpolate', ['linear'], ['zoom'],
        5.8, 'hsla(0,0%,85%,0.53)',
        6, '#50535a',
      ],
    },
  },
  highway_motorway_subtle: { paint: { 'line-color': '#2e2e36' } },
}

// At country scale the coast and city weather should read before roads.
// Keep large-scale street names and transport geometry when zooming in.
const BRIGHT_OVERRIDES: Record<string, LayerOverride> = {
  background: { paint: { 'background-color': '#f5f3e9' } },
  water: { paint: { 'fill-color': '#a4d5ef', 'fill-outline-color': '#93c8e3' } },
  ferry: { paint: { 'line-opacity': ['interpolate', ['linear'], ['zoom'], 5, 0, 7, .14, 10, .78] } },
  'landcover-wood': { paint: { 'fill-color': '#9acd9c', 'fill-opacity': .54 } },
  'landcover-grass': { paint: { 'fill-color': '#c4dfac', 'fill-opacity': .5 } },
  park: { paint: { 'fill-color': '#b0d7a4' } },
  'highway-motorway': { paint: { 'line-color': '#ffc970' } },
  'highway-trunk': { paint: { 'line-color': '#ffdf9a' } },
  'highway-motorway-casing': { paint: { 'line-color': '#edb76b' } },
  'highway-shield-non-us': { minzoom: 8.5 },
  'label_town': { minzoom: 7.7 },
  'label_state': { minzoom: 7 },
  boundary_2: { paint: { 'line-color': '#99a5b3', 'line-width': 1.1 } },
  'railway-transit': { filter: TRANSIT_FILTER },
  'railway-transit-hatching': { filter: TRANSIT_FILTER },
}

// Place names in the reader's language. The tiles spell the English name in
// two ways, and most Danish towns only have their local name.
export const PLACE_NAME: Record<Locale, Expression> = {
  da: ['coalesce', ['get', 'name:da'], ['get', 'name']],
  en: ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name']],
}

function applyOverrides(
  style: maplibregl.StyleSpecification,
  overrides: Record<string, LayerOverride>,
  locale: Locale
): maplibregl.StyleSpecification {
  if (overrides === BRIGHT_OVERRIDES && style.sources.ne2_shaded) {
    // At national zoom the vector landcover tiles are sparse. Blend the
    // style's own shaded terrain below its detailed coastlines and roads.
    style.layers.splice(1, 0, {
      id: 'natural-relief', type: 'raster', source: 'ne2_shaded', maxzoom: 9,
      paint: { 'raster-opacity': ['interpolate', ['linear'], ['zoom'], 5, .47, 7, .33, 9, 0] },
    })
  }
  for (const layer of style.layers) {
    if (layer.type === 'fill' && layer.paint?.['fill-pattern'] === 'wood-pattern') {
      // The dark style references a pattern absent from OpenFreeMap's sprite.
      delete layer.paint['fill-pattern']
      layer.paint['fill-color'] = '#202323'
    }
    if (layer.type === 'symbol' && layer['source-layer'] === 'poi' && layer.layout && layer.id !== 'poi_transit') {
      // Unbounded POI categories reference non-existent icons. Street-level
      // place names stay available, while transport icons keep priority.
      delete layer.layout['icon-image']
    }
    if (layer.type === 'symbol' && layer['source-layer'] === 'water_name') {
      layer.layout = { ...layer.layout, 'text-field': PLACE_NAME[locale] }
    }
    if (layer.type === 'symbol' && layer['source-layer'] === 'place') {
      layer.layout = { ...layer.layout, 'text-field': PLACE_NAME[locale] }
      const dark = overrides === DARK_OVERRIDES
      if (dark) {
        delete layer.layout['icon-image']
        delete layer.layout['icon-size']
        const size = DARK_PLACE_SIZE[layer.id]
        if (size) {
          layer.layout['text-size'] = size
          layer.layout['text-transform'] = 'none'
          // Without the dot, the name belongs right on top of the place.
          layer.layout['text-anchor'] = 'center'
          layer.layout['text-offset'] = [0, 0]
          layer.layout['text-max-width'] = 8
        }
      }
      layer.paint = { ...layer.paint, 'text-color': dark ? '#a3a8af' : '#3f5164',
        'text-halo-color': dark ? 'rgba(8,11,16,.88)' : '#fff', 'text-halo-width': dark ? 1.3 : 1.5, 'text-halo-blur': .4 }
    }
    const o = overrides[layer.id]
    if (!o) continue
    if (o.minzoom !== undefined) layer.minzoom = o.minzoom
    if (o.paint) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ;(layer as any).paint = { ...(layer as any).paint, ...o.paint }
    }
    if (o.filter !== undefined) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ;(layer as any).filter = o.filter
    }
  }
  return style
}

const CARTO_ATTRIBUTION =
  '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> © <a href="https://carto.com/attributions">CARTO</a>'

function cartoRasterFallback(variant: 'dark_all' | 'rastertiles/voyager', paint: Record<string, number>): maplibregl.StyleSpecification {
  return {
    version: 8,
    glyphs: OFM_GLYPHS,
    sprite: OFM_SPRITE,
    sources: {
      'tiles-base': {
        type: 'raster',
        tiles: [
          `https://a.basemaps.cartocdn.com/${variant}/{z}/{x}/{y}.png`,
          `https://b.basemaps.cartocdn.com/${variant}/{z}/{x}/{y}.png`,
        ],
        tileSize: 256,
        attribution: CARTO_ATTRIBUTION,
      },
    },
    layers: [{ id: 'base-raster', type: 'raster', source: 'tiles-base', paint }],
  }
}

const FALLBACKS: Record<'light' | 'dark', () => maplibregl.StyleSpecification> = {
  dark: () =>
    cartoRasterFallback('dark_all', {
      'raster-brightness-min': 0.08,
      'raster-brightness-max': 0.95,
      'raster-contrast': 0.25,
      'raster-saturation': -0.1,
    }),
  light: () =>
    cartoRasterFallback('rastertiles/voyager', {
      'raster-contrast': 0.1,
      'raster-brightness-max': 0.95,
    }),
}

const SATELLITE_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  glyphs: OFM_GLYPHS,
  sprite: OFM_SPRITE,
  sources: {
    'tiles-satellite': {
      type: 'raster',
      // ESRI World Imagery — free with attribution, note {y}/{x} path order
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      attribution:
        '© Esri, Maxar, GeoEye, Earthstar Geographics, CNES/Airbus DS, USDA, USGS, AeroGRID, IGN, GIS User Community',
    },
  },
  layers: [{ id: 'base-satellite', type: 'raster', source: 'tiles-satellite' }],
}

const cache = new Map<string, Promise<maplibregl.StyleSpecification>>()

/**
 * Resolve the base style spec for a map style. Vector styles are fetched
 * once and cached; a fetch failure resolves to the raster fallback WITHOUT
 * caching, so the next style switch retries OpenFreeMap.
 */
export function getBaseStyle(style: MapStyle, locale: Locale = 'da'): Promise<maplibregl.StyleSpecification> {
  if (style === 'satellite') return Promise.resolve(SATELLITE_STYLE)
  const key = style + ' ' + locale
  const cached = cache.get(key)
  if (cached) return cached
  const promise = fetch(STYLE_URLS[style], { signal: AbortSignal.timeout(6000) })
    .then((res) => {
      if (!res.ok) throw new Error(`style fetch ${res.status}`)
      return res.json() as Promise<maplibregl.StyleSpecification>
    })
    .then((spec) => applyOverrides(spec, style === 'dark' ? DARK_OVERRIDES : BRIGHT_OVERRIDES, locale))
    .catch((err) => {
      console.warn(`[map] OpenFreeMap ${style} style unavailable, using raster fallback:`, err)
      cache.delete(key)
      return FALLBACKS[style]()
    })
  cache.set(key, promise)
  return promise
}
