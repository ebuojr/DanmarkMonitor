'use client'

import { useEffect, useRef } from 'react'
import maplibregl from 'maplibre-gl'
import useSWR from 'swr'
import { fetcher } from '@/lib/hooks/fetcher'
import { areaName, missingColor, municipalities, statColor, statHeight, statNumber } from '@/lib/statistics'
import { columnHeight, labelPoints, type Expression } from '@/lib/map/columns'
import type { StatControls } from '@/lib/hooks/useStatistics'
import type { observeViewport } from '@/lib/map/viewport'
import { placeName } from '@/lib/i18n/source'
import { useLocale, useText } from '@/components/LocaleProvider'

interface Props extends StatControls {
  map: maplibregl.Map
  epoch: number
  viewport: ReturnType<typeof observeViewport>
  /** Raised 3D columns instead of flat areas. */
  columns: boolean
}

const source = 'municipalities'
const labelSource = 'municipality-labels'
const area = 'municipality-area'
const edge = 'municipality-edge'
const active = 'municipality-selected'
const hover = 'municipality-hover'
const label = 'municipality-label'
const chosenLabel = 'municipality-chosen'
// Close up, a steep view keeps tall neighbours from covering a small city.
const closePitch = 32
const nobody: maplibregl.FilterSpecification = ['==', ['get', 'code'], -1]
// Municipality names give way to towns and villages from here.
const townZoom = 9.6

// 45 % of the way to the dark sea, so the bands stay distinguishable.
function faded(color: string) {
  const mix = [1, 3, 5].map((at, i) => Math.round(parseInt(color.slice(at, at + 2), 16) * 0.55 + [11, 16, 26][i] * 0.45))
  return 'rgb(' + mix.join(',') + ')'
}

export function MunicipalityLayer({ map, epoch, view, select, viewport, columns }: Props) {
  const locale = useLocale()
  const { statistics: t } = useText()
  const { data: shapes, error, mutate } = useSWR<GeoJSON.FeatureCollection>('/maps/kommuner.geojson', fetcher, {
    revalidateOnFocus: false, revalidateIfStale: false, errorRetryCount: 2,
  })
  const { selection: { metric, code }, rows, domain } = view
  const latest = useRef({ view, select })
  useEffect(() => { latest.current = { view, select } }, [view, select])

  // Runs before the camera effect below, so the first fit is already tilted.
  useEffect(() => { viewport.setTilt(columns) }, [viewport, columns])
  useEffect(() => () => viewport.setTilt(false), [viewport])

  useEffect(() => {
    const style = map.style
    if (!shapes || !style || !map.getSource('journey-stops')) return
    // Keep place names above the shading and road casings below the boundaries.
    const places = map.getStyle().layers.filter((layer: maplibregl.LayerSpecification) =>
      layer.type === 'symbol' && layer['source-layer'] === 'place') as Extract<maplibregl.LayerSpecification, { type: 'symbol' }>[]
    const before = places[0]?.id ?? 'weather-labels'
    map.addSource(source, { type: 'geojson', data: shapes })
    map.addSource(labelSource, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
    if (columns) {
      // Soft light from the upper left keeps roofs close to the key's colours.
      map.setLight({ anchor: 'viewport', color: '#fff', intensity: 0.32, position: [1.3, 215, 32] })
      map.addLayer({ id: area, source, type: 'fill-extrusion', paint: {
        'fill-extrusion-color': missingColor, 'fill-extrusion-height': 0,
        'fill-extrusion-opacity': 0.96, 'fill-extrusion-vertical-gradient': true,
      } }, before)
      // Lines are painted on the ground, behind the columns. A pale roof marks
      // the hovered one, and a selection fades the municipalities around it.
      map.addLayer({ id: hover, source, type: 'fill-extrusion', filter: nobody,
        paint: { 'fill-extrusion-color': '#fff', 'fill-extrusion-opacity': 0.4 },
      }, before)
    } else {
      map.addLayer({ id: area, source, type: 'fill', paint: {
        'fill-color': missingColor, 'fill-opacity': 0.84, 'fill-antialias': true,
        'fill-color-transition': { duration: 130 },
      } }, before)
      map.addLayer({ id: edge, source, type: 'line', paint: {
        'line-color': '#f4f9ff', 'line-opacity': 0.55,
        'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.55, 10, 1.4],
      } }, before)
      for (const id of [hover, active]) {
        map.addLayer({ id, source, type: 'line', filter: nobody,
          paint: { 'line-color': id === active ? '#fff' : '#f1faff', 'line-width': id === active ? 3.2 : 1.8 },
        }, before)
      }
    }
    map.addLayer({ id: label, source: labelSource, type: 'symbol', minzoom: 7.2, maxzoom: townZoom,
      layout: {
        'text-field': ['format', ['get', 'name'], {}, '\n', {}, ['get', 'value'], { 'font-scale': 0.92 }],
        'text-font': ['Noto Sans Bold'], 'text-max-width': 9, 'text-line-height': 1.25, 'text-padding': 5,
        'text-size': ['interpolate', ['linear'], ['zoom'], 7.2, 12, 9.6, 16],
        'symbol-sort-key': ['get', 'order'],
      },
      paint: { 'text-color': '#fff', 'text-halo-color': 'rgba(6,16,36,.86)', 'text-halo-width': 1.5, 'text-halo-blur': 0.4 },
    })
    // The chosen area keeps its label at every zoom, on top of its column.
    map.addLayer({ id: chosenLabel, source: labelSource, type: 'symbol', filter: nobody,
      layout: {
        'text-field': ['format', ['get', 'name'], {}, '\n', {}, ['get', 'value'], { 'font-scale': 0.92 }],
        'text-font': ['Noto Sans Bold'], 'text-max-width': 9, 'text-line-height': 1.25, 'text-size': 17,
        'text-allow-overlap': true,
      },
      paint: { 'text-translate-anchor': 'viewport', 'text-color': '#fff', 'text-halo-color': 'rgba(6,16,36,.92)', 'text-halo-width': 1.8, 'text-halo-blur': 0.4 },
    })
    // The base map's label colours are chosen for its own quiet background.
    for (const place of places) {
      map.setLayerZoomRange(place.id, Math.max(place.minzoom ?? 0, townZoom), Math.max(place.maxzoom ?? 24, townZoom))
      map.setPaintProperty(place.id, 'text-color', '#fff')
      map.setPaintProperty(place.id, 'text-halo-color', 'rgba(6,16,36,.86)')
      map.setPaintProperty(place.id, 'text-halo-width', 1.5)
    }

    const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, className: 'stat-tooltip', offset: 14 })
    let last = ''
    const leave = () => {
      map.getCanvas().style.cursor = ''
      if (last && map.style === style && map.getLayer(hover)) map.setFilter(hover, nobody)
      last = ''
      popup.remove()
    }
    const move = (event: maplibregl.MapLayerMouseEvent) => {
      if (!window.matchMedia('(hover: hover)').matches || !event.features?.length || map.isMoving()) return
      const under = String(event.features[0].properties.code)
      const { selection, series, index } = latest.current.view
      map.getCanvas().style.cursor = 'pointer'
      const name = areaName(under, locale)
      if (under !== last) {
        map.setFilter(hover, ['==', ['get', 'code'], Number(under)])
        last = under
      }
      const text = name + ' · ' + statNumber(selection.metric, series?.[under]?.[index], locale)
      popup.setLngLat(event.lngLat)
      if (popup.getElement()?.textContent !== text) popup.setText(text)
      if (!popup.isOpen()) popup.addTo(map)
    }
    const choose = (event: maplibregl.MapLayerMouseEvent) => {
      const under = event.features?.[0]?.properties.code
      if (under == null) return
      leave()
      latest.current.select({ ...latest.current.view.selection, code: String(under) }, true)
    }
    map.on('click', area, choose)
    map.on('mousemove', area, move)
    map.on('mouseleave', area, leave)
    map.on('movestart', leave)
    return () => {
      map.off('click', area, choose)
      map.off('mousemove', area, move)
      map.off('mouseleave', area, leave)
      map.off('movestart', leave)
      leave()
      // The parent can dispose the map first, and a style change replaces
      // all its layers. Only touch the style that created this instance.
      if (map.style !== style) return
      for (const layer of [chosenLabel, label, active, hover, edge, area]) {
        if (map.getLayer(layer)) map.removeLayer(layer)
      }
      for (const id of [labelSource, source]) if (map.getSource(id)) map.removeSource(id)
      for (const place of places) {
        if (!map.getLayer(place.id)) continue
        map.setLayerZoomRange(place.id, place.minzoom ?? 0, place.maxzoom ?? 24)
        for (const property of ['text-color', 'text-halo-color', 'text-halo-width', 'text-opacity'] as const) {
          map.setPaintProperty(place.id, property, place.paint?.[property])
        }
      }
    }
  }, [epoch, map, shapes, columns, locale])

  useEffect(() => {
    if (!shapes || !map.style || !map.getLayer(area)) return
    // Updating paint keeps the same polygons and camera while scrubbing time.
    const chosen = columns && rows.some(row => row.code === code)
    const colors = rows.flatMap(row => [Number(row.code),
      chosen && row.code !== code ? faded(statColor(metric, row.value)) : statColor(metric, row.value)])
    const color = ['match', ['get', 'code'], ...colors, missingColor]
    if (columns) {
      const heights = rows.flatMap(row => [Number(row.code), statHeight(domain, row.value)])
      const share: Expression = ['match', ['get', 'code'], ...heights, 0]
      // Pixels at any zoom, so a selected city never towers past the camera.
      const tallest = Math.min(170, map.getContainer().parentElement!.clientHeight * 0.19)
      map.setPaintProperty(area, 'fill-extrusion-color', color)
      map.setPaintProperty(area, 'fill-extrusion-height', columnHeight(share, tallest))
      map.setPaintProperty(hover, 'fill-extrusion-base', columnHeight(share, tallest))
      map.setPaintProperty(hover, 'fill-extrusion-height', columnHeight(share, tallest, 2))
    } else map.setPaintProperty(area, 'fill-color', color)

    const values = new Map(rows.map((row, order) => [row.code, { order, value: statNumber(metric, row.value, locale) }]))
    const labels = map.getSource(labelSource) as maplibregl.GeoJSONSource | undefined
    labels?.setData({ type: 'FeatureCollection', features: labelPoints(shapes).map(({ code, name, point }) => ({
      type: 'Feature', geometry: { type: 'Point', coordinates: point }, properties: { code: Number(code), name: placeName(name, locale), ...values.get(code) },
    })) })

    map.setFilter(label, ['!=', ['get', 'code'], Number(code)])
    map.setFilter(chosenLabel, ['==', ['get', 'code'], Number(code)])
    const own = rows.find(row => row.code === code)
    const lift = columns && own ? statHeight(domain, own.value) * Math.min(170, map.getContainer().parentElement!.clientHeight * 0.19) : 0
    // The label belongs on the roof, which rises on screen as the map tilts.
    const raise = () => {
      if (map.style && map.getLayer(chosenLabel)) {
        map.setPaintProperty(chosenLabel, 'text-translate', [0, -Math.round(lift * Math.sin(map.getPitch() * Math.PI / 180))])
      }
    }
    raise()
    map.on('pitch', raise)
    // Do not repeat its name for the town underneath. The base map keeps the
    // Danish name in `name`, whichever language it shows.
    for (const place of map.getStyle().layers) {
      if (place.type === 'symbol' && place['source-layer'] === 'place') {
        map.setPaintProperty(place.id, 'text-opacity', ['case', ['==', ['get', 'name'], areaName(code)], 0, 1])
      }
    }
    return () => { map.off('pitch', raise) }
  }, [map, epoch, shapes, rows, metric, domain, columns, code, locale])
  useEffect(() => {
    if (!shapes || !map.style || !map.getLayer(active)) return
    map.setFilter(active, ['==', ['get', 'code'], Number(code)])
  }, [code, epoch, map, shapes, columns])

  // Repeat searches should undo a manual pan. Changing the date or metric
  // should preserve the current camera.
  useEffect(() => {
    if (!map.style) return
    const chosen = municipalities.find(m => m.code === code)
    viewport.sync()
    if (!chosen) {
      viewport.home()
      return
    }
    viewport.leaveOverview()
    const [west, south, east, north] = chosen.bounds
    // fitBounds turns the map north unless it is told the current bearing.
    map.fitBounds([[west, south], [east, north]], {
      ...viewport.angle(), pitch: viewport.angle().pitch && closePitch, padding: 14, maxZoom: 12, duration: 480,
    })
  }, [code, view.focusRequest, map, viewport])

  return error && !shapes ? (
    <button className="map-notice stat-retry glass" onClick={() => void mutate()}>{t.retryBoundaries}</button>
  ) : null
}
