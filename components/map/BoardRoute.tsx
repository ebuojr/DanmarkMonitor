'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import maplibregl from 'maplibre-gl'
import { LocateFixed, MapPin, Plane, Route, X } from 'lucide-react'
import type { Aircraft } from '@/lib/types/flights'
import { AIRPORTS, scheduledRoute, type AirportPoint, type BoardSelection } from '@/lib/flightNavigation'
import { estimatedDate } from '@/lib/api/board-time'
import { gateLabel, localTime } from '@/lib/boardDisplay'
import { connectionLine } from '@/lib/map/itinerary'
import { dateLabel, formatNumber, timeLabel } from '@/lib/display'
import { CollapseChevron } from './CollapseChevron'

interface Props {
  map: maplibregl.Map
  epoch: number
  request: BoardSelection
  selection: BoardSelection
  aircraft: Aircraft | null
  aircraftTime?: string
  outdated: boolean
  onClose: () => void
}

function airportMarker(map: maplibregl.Map, airport: AirportPoint) {
  const label = document.createElement('span')
  label.className = 'airport-marker'
  label.textContent = airport.iata
  label.title = airport.name
  return new maplibregl.Marker({ element: label, anchor: 'bottom', offset: [0, -6] })
    .setLngLat([airport.lon, airport.lat]).addTo(map)
}

export function BoardRoute({ map, epoch, request, selection, aircraft, aircraftTime, outdated, onClose }: Props) {
  const { airport, flight, direction } = selection
  const local = AIRPORTS[airport]
  const route = useMemo(() => scheduledRoute(selection), [selection])
  const points = useMemo(() => route ? [route.origin, route.destination] : [local], [route, local])
  const line = useMemo(() => route ? connectionLine(route.origin, route.destination) : [], [route])
  const aircraftId = aircraft?.id
  const [expanded, setExpanded] = useState(false)
  const fitted = useRef<{ request: BoardSelection; key: string } | null>(null)
  const showingRoute = useRef(false)
  const showAirport = useCallback(() => {
    showingRoute.current = false
    map.easeTo({ center: [local.lon, local.lat], zoom: 12, duration: 450 })
  }, [local, map])
  const fitRoute = useCallback((duration = 620) => {
    if (!line.length) {
      showAirport()
      return
    }
    showingRoute.current = true
    const bounds = line.reduce((box, p) => box.extend(p), new maplibregl.LngLatBounds())
    // The short portrait frame already reserves the airport labels and
    // attribution. Extra fitBounds margins would shift its Mercator centre.
    const compact = getComputedStyle(map.getContainer()).getPropertyValue('--route-marker-space')
    const padding = { left: 30, right: 30, top: compact ? 0 : 40, bottom: compact ? 0 : 8 }
    map.fitBounds(bounds, { maxZoom: 10, padding, duration })
  }, [line, showAirport, map])
  const locate = useCallback(() => {
    if (!aircraft) return fitRoute()
    showingRoute.current = false
    map.easeTo({ center: [aircraft.lon, aircraft.lat], zoom: 9, duration: 480 })
  }, [aircraft, map, fitRoute])

  // The key changes when tracking starts or ends. Panning is left alone
  // when the next position update arrives for the same aircraft.
  useEffect(() => {
    const key = aircraftId ?? points.map(a => a.iata).join('-')
    if (fitted.current?.request === request && fitted.current.key === key) return
    const frame = requestAnimationFrame(() => { fitted.current = { request, key }; locate() })
    return () => cancelAnimationFrame(frame)
  }, [aircraftId, locate, points, request])

  // Keep the entire connection visible through device rotation. Respect
  // manual navigation or a deliberate zoom to just the airport/aircraft.
  useEffect(() => {
    let frame = 0
    const move = (event: { originalEvent?: unknown }) => {
      if (event.originalEvent) showingRoute.current = false
    }
    const resize = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        if (showingRoute.current && !map.isMoving()) fitRoute(0)
      })
    }
    map.on('movestart', move)
    map.on('resize', resize)
    return () => {
      cancelAnimationFrame(frame)
      map.off('movestart', move)
      map.off('resize', resize)
    }
  }, [map, fitRoute])

  useEffect(() => {
    const markers = points.map(p => airportMarker(map, p))
    markersRef.current = markers.map((marker, i) => ({ marker, lon: points[i].lon, lat: points[i].lat }))
    const path = map.getSource('board-connection') as maplibregl.GeoJSONSource | undefined
    path?.setData({
      type: 'FeatureCollection',
      features: line.length ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line } }] : [],
    })
    return () => {
      markers.forEach(marker => marker.remove())
      if (map.getContainer().isConnected && map.getSource('board-connection') === path) {
        path?.setData({ type: 'FeatureCollection', features: [] })
      }
    }
  }, [map, points, line, epoch])

  // Close to the airport the two labels share the same spot. Lift the airport
  // code above the flight number for as long as they would overlap.
  const markersRef = useRef<{ marker: maplibregl.Marker; lon: number; lat: number }[]>([])
  useEffect(() => {
    const place = () => {
      const plane = aircraft && map.project([aircraft.lon, aircraft.lat])
      for (const { marker, lon, lat } of markersRef.current) {
        const airport = map.project([lon, lat])
        const planeTop = plane ? plane.y - 52 : 0
        const overlap = plane && Math.abs(plane.x - airport.x) < 66 &&
          airport.y - 6 > planeTop && airport.y - 36 < plane.y - 18
        marker.setOffset([0, overlap ? Math.min(-6, planeTop - 4 - airport.y) : -6])
        marker.getElement().toggleAttribute('data-lifted', !!overlap)
      }
    }
    place()
    map.on('move', place)
    return () => { map.off('move', place) }
  }, [map, aircraft, points, epoch])

  const other = flight.otherIata || flight.city || 'Ukendt'
  const from = direction === 'A' ? other : airport
  const to = direction === 'A' ? airport : other
  const info = [flight.airline, flight.terminal,
    flight.gate && gateLabel(selection) + ' ' + flight.gate, flight.status].filter(Boolean)
  const date = estimatedDate(flight)
  const otherAirport = route && (direction === 'A' ? route.origin : route.destination)
  return (
    <article className="map-detail board-detail board-route" aria-label="Valgt fly" aria-live="polite" data-expanded={expanded}>
      <header>
        <Plane size={17} />
        <b>{flight.flightNo || 'Fly'}<span className="route-compact"> · {from} → {to}</span></b>
        {aircraft ? <span className="signal-tag">LIVE</span> : <span className="route-label">{route ? 'Planlagt rute' : 'Lufthavn'}</span>}
        <span className="route-compact route-status">{outdated ? 'Ikke bekræftet' : flight.status || localTime(flight.expected)}</span>
        <div className="route-compact route-toggle">
          <CollapseChevron open={expanded} onToggle={() => setExpanded(open => !open)} />
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Luk flydetaljer"><X size={18}/></button>
      </header>
      <div className="route-info" tabIndex={expanded ? 0 : undefined}>
        <h3>{from} → {to}</h3>
        <p>{direction === 'A' ? 'Fra' : 'Til'} {flight.city || other} · {date && dateLabel(date)}{' '}
          {flight.delayed && <s>{localTime(flight.scheduled)} </s>}{localTime(flight.expected)}</p>
        {info.length > 0 && <p className="subtle">{info.join(' · ')}</p>}
        {aircraft ?
          <p className="source">ADS-B · {aircraft.callsign} · {timeLabel(aircraft.positionAt ?? aircraftTime)} · {formatNumber(aircraft.alt)} ft · {formatNumber(aircraft.speed * 1.852)} km/t</p> :
          <p className="source">{outdated ? 'Flyet kan ikke længere bekræftes på tavlen. ' : 'Ingen bekræftet liveposition. '}
            {route ? 'Linjen viser forbindelsen mellem lufthavnene.' : 'Kun lufthavnen er kendt.'}</p>}
      </div>
      <div className="route-actions">
        {route && <button onClick={() => fitRoute()}><Route size={15}/>Hele ruten</button>}
        {aircraft && <button onClick={locate}><LocateFixed size={15}/>Find fly</button>}
        <button onClick={showAirport}><MapPin size={15}/>{airport}</button>
        {!aircraft && otherAirport && <button onClick={() => {
          showingRoute.current = false
          map.easeTo({ center: [otherAirport.lon, otherAirport.lat], zoom: 12, duration: 450 })
        }}><MapPin size={15}/>{otherAirport.iata}</button>}
      </div>
    </article>
  )
}
