'use client'

import { useState } from 'react'
import { formatNumber, timeLabel } from '@/lib/display'
import { LocateFixed, Plane, Route, X } from 'lucide-react'
import { CollapseChevron } from '@/components/map/CollapseChevron'
import type { FlightRoute, RouteAirport } from '@/lib/types/flights'

interface Props {
  callsign: string
  /** Typical route for the callsign (adsbdb) — null when unresolved. */
  route: FlightRoute | null
  /** Plane is far off the typical route's path — data likely stale. */
  routeMismatch?: boolean
  updatedAt?: string | number
  alt: number
  speed: number
  onClose: () => void
  onLocate: () => void
  onRoute: () => void
}

function airportLabel(a: RouteAirport): string {
  const place = a.municipality || a.name
  return a.iata ? `${place} (${a.iata})` : place
}

export function FlightPanel({ callsign, route, routeMismatch, updatedAt, alt, speed, onClose, onLocate, onRoute }: Props) {
  const [open, setOpen] = useState(true)
  const knownRoute = route && !routeMismatch ? route : null
  return (
    <article className="map-detail board-detail" aria-label="Valgt fly">
      <header>
        <Plane size={17} />
        <b>{callsign}</b>
        <span className="signal-tag">LIVE</span>
        <CollapseChevron open={open} onToggle={() => setOpen(o => !o)} />
        <button className="icon-btn" onClick={onClose} aria-label="Luk flydetaljer"><X size={18}/></button>
      </header>
      {open && <>
        <div className="route-info">
          {knownRoute ? <>
            <h3>{knownRoute.origin.iata || airportLabel(knownRoute.origin)} → {knownRoute.destination.iata || airportLabel(knownRoute.destination)}</h3>
            <p className="subtle">Typisk rute · {airportLabel(knownRoute.origin)} → {airportLabel(knownRoute.destination)}</p>
          </> : <p className="subtle">{routeMismatch
            ? 'Positionen afviger fra den typiske rute. Ruten kan ikke bekræftes.'
            : 'Ruten er ikke oplyst.'}</p>}
          {knownRoute?.airline && <p>{knownRoute.airline}</p>}
          <div className="flight-readings">
            <div><small>Højde</small><b>{formatNumber(alt)} ft</b></div>
            <div><small>Hastighed</small><b>{formatNumber(speed * 1.852)} km/t</b></div>
          </div>
          <p className="source">adsb.lol · {timeLabel(updatedAt)}{knownRoute && ' · Rute fra adsbdb'}</p>
        </div>
        <div className="route-actions">
          <button onClick={onLocate}><LocateFixed size={15}/>Find fly</button>
          {knownRoute && <button onClick={onRoute}><Route size={15}/>Vis typisk rute</button>}
        </div>
      </>}
    </article>
  )
}
