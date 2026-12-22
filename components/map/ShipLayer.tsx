'use client'

import { useEffect, useRef, useState } from 'react'
import type maplibregl from 'maplibre-gl'
import useSWR from 'swr'
import { LocateFixed, Ship as ShipIcon, X } from 'lucide-react'
import { CollapseChevron } from './CollapseChevron'
import { useShips } from '@/lib/hooks/useShips'
import { dateLabel, timeLabel } from '@/lib/display'
import { knotsLabel, SHIP_TYPES, shipName, shipType, wake } from '@/lib/ships'
import { fetchShipTrack, sourceNames } from '@/lib/ships-live'
import { createSourceAnimator, type SourceAnimator } from '@/lib/map/animateSource'
import { useLocale, useText } from '@/components/LocaleProvider'

interface Props {
  map: maplibregl.Map
  epoch: number
  selected: number | null
  onClose: () => void
}

const source = 'ships'
const trail = 'ship-trail'
const credit = '<a href="https://openwaters.io/ais/" target="_blank" rel="noopener noreferrer">Open Waters AIS</a> · <a href="https://www.aishub.net" target="_blank" rel="noopener noreferrer">AISHub</a> · <a href="https://aisstream.io" target="_blank" rel="noopener noreferrer">aisstream.io</a> · BarentsWatch (NLOD) · Fintraffic (CC BY 4.0)'
const archive = (agency: string) => `<a href="http://aisdata.ais.dk/" target="_blank" rel="noopener noreferrer">${agency}</a>`
export const shipLayer = 'ship-icons'

// A pointed hull under way, a round mark at rest.
function drawShip(color: string, moving: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 48
  const ctx = canvas.getContext('2d')!
  const shape = new Path2D(moving ? 'M24 5C30 12 33 19 33 27V40Q24 44 15 40V27C15 19 18 12 24 5Z' : 'M24 14a10 10 0 1 0 .01 0Z')
  ctx.lineWidth = 5
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#0b1220'
  ctx.stroke(shape)
  ctx.fillStyle = color
  ctx.fill(shape)
  return ctx.getImageData(0, 0, 48, 48)
}

export function ShipLayer({ map, epoch, selected, onClose }: Props) {
  const locale = useLocale()
  const { ships: t, shipTypes } = useText()
  const { ships, tracks, second, moment, live, credits } = useShips()
  const recorded = !!tracks
  const animator = useRef<SourceAnimator | null>(null)
  const { data: sailed } = useSWR(live && selected != null && selected > 0 ? ['ship-track', selected] : null,
    ([, id]) => fetchShipTrack(id), { refreshInterval: 60_000, revalidateOnFocus: false, errorRetryCount: 2 })
  const [open, setOpen] = useState(true)
  const ship = selected == null ? undefined : ships.find(s => s.id === selected)

  useEffect(() => {
    const style = map.style
    if (!style || !map.getSource('journey-stops')) return
    for (const { type, color } of SHIP_TYPES) {
      for (const moving of [true, false]) {
        const id = 'ship-' + type + (moving ? '' : '-still')
        if (!map.hasImage(id)) map.addImage(id, drawShip(color, moving), { pixelRatio: 2 })
      }
    }
    const empty: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] }
    map.addSource(trail, { type: 'geojson', data: empty })
    map.addSource(source, { type: 'geojson', data: empty, attribution: recorded ? archive(t.agency) : credit })
    animator.current = createSourceAnimator(map, source, { durationMs: 4000, maxFps: 12 })
    map.addLayer({ id: trail, source: trail, type: 'line', layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#8abcff', 'line-width': 3, 'line-opacity': 0.85 } })
    map.addLayer({ id: shipLayer, source, type: 'symbol',
      layout: {
        'icon-image': ['get', 'icon'], 'icon-rotate': ['get', 'course'], 'icon-rotation-alignment': 'map',
        'icon-size': ['interpolate', ['linear'], ['zoom'], 5, 0.42, 8, 0.72, 12, 1.15],
        'icon-allow-overlap': true, 'icon-ignore-placement': true,
        'symbol-sort-key': ['get', 'length'],
      },
    })
    // Names only once there is room for them.
    map.addLayer({ id: 'ship-names', source, type: 'symbol', minzoom: 9.5,
      layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-anchor': 'top', 'text-offset': [0, 0.9], 'text-max-width': 14 },
      paint: { 'text-color': '#fff', 'text-halo-color': 'rgba(6,16,36,.86)', 'text-halo-width': 1.4 },
    })
    return () => {
      animator.current?.dispose()
      animator.current = null
      if (map.style !== style) return
      for (const id of ['ship-names', shipLayer, trail]) if (map.getLayer(id)) map.removeLayer(id)
      for (const id of [source, trail]) if (map.getSource(id)) map.removeSource(id)
    }
  }, [map, epoch, recorded, t])

  useEffect(() => {
    if (!map.style) return
    // Live positions arrive once a minute. Sail to them instead of jumping.
    animator.current?.update(ships.map(s => ({
      id: String(s.id), lon: s.lon, lat: s.lat,
      properties: { id: s.id, name: shipName(s.name, locale), length: s.length, course: s.course ?? 0, icon: 'ship-' + s.type + (s.course == null ? '-still' : '') },
    })))
  }, [map, epoch, ships, recorded, locale])

  useEffect(() => {
    if (!map.style) return
    const track = selected == null ? undefined : tracks?.find(s => s.id === selected)
    const lines = track ? [wake(track, second)] : sailed ?? []
    const layer = map.getSource(trail) as maplibregl.GeoJSONSource | undefined
    layer?.setData({ type: 'FeatureCollection', features: lines.filter(line => line.length > 1)
      .map(line => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line } })) })
  }, [map, epoch, selected, tracks, second, sailed, recorded])

  if (selected == null) return null
  const kind = ship && shipType(ship.type)
  return (
    <article className="map-detail board-detail" aria-label={t.selected}>
      <header>
        <ShipIcon size={17}/>
        <b>{ship ? shipName(ship.name, locale) : t.ship}</b>
        <CollapseChevron open={open} onToggle={() => setOpen(o => !o)}/>
        <button className="icon-btn" onClick={onClose} aria-label={t.close}><X size={18}/></button>
      </header>
      {open && <>
        <div className="route-info">
          {ship && kind ? <>
            <p className="ship-kind"><i style={{ background: kind.color }}/>{shipTypes[kind.type]}</p>
            {ship.to && <p className="subtle">{t.destination(ship.to)}</p>}
            <div className="flight-readings">
              <div><small>{t.speed}</small><b>{knotsLabel(ship.knots, locale)}</b></div>
              <div><small>{t.length}</small><b>{ship.length ? ship.length + ' m' : t.unknown}</b></div>
            </div>
          </> : <p className="subtle">{t.noPosition}</p>}
          <p className="source">{moment ? <>{t.recording(dateLabel(moment, locale), timeLabel(moment))} · {t.agency}</>
            : <>{!!ship?.seen && t.received(timeLabel(ship.seen))}{sourceNames(credits)}{sailed?.length ? t.track : ''}</>}</p>
        </div>
        {ship && <div className="route-actions">
          <button onClick={() => map.easeTo({ center: [ship.lon, ship.lat], zoom: Math.max(map.getZoom(), 11), duration: 450 })}><LocateFixed size={15}/>{t.find}</button>
        </div>}
      </>}
    </article>
  )
}
