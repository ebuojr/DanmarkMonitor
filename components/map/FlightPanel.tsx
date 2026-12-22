'use client'

import { useState } from 'react'
import { formatNumber, timeLabel } from '@/lib/display'
import { LocateFixed, Plane, Route, X } from 'lucide-react'
import { CollapseChevron } from '@/components/map/CollapseChevron'
import { useLocale, useText } from '@/components/LocaleProvider'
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
  const locale = useLocale()
  const { flights: t } = useText()
  const [open, setOpen] = useState(true)
  const knownRoute = route && !routeMismatch ? route : null
  return (
    <article className="map-detail board-detail" aria-label={t.selected}>
      <header>
        <Plane size={17} />
        <b>{callsign}</b>
        <span className="signal-tag">LIVE</span>
        <CollapseChevron open={open} onToggle={() => setOpen(o => !o)} />
        <button className="icon-btn" onClick={onClose} aria-label={t.close}><X size={18}/></button>
      </header>
      {open && <>
        <div className="route-info">
          {knownRoute ? <>
            <h3>{knownRoute.origin.iata || airportLabel(knownRoute.origin)} → {knownRoute.destination.iata || airportLabel(knownRoute.destination)}</h3>
            <p className="subtle">{t.typicalRoute}{airportLabel(knownRoute.origin)} → {airportLabel(knownRoute.destination)}</p>
          </> : <p className="subtle">{routeMismatch ? t.mismatch : t.noRoute}</p>}
          {knownRoute?.airline && <p>{knownRoute.airline}</p>}
          <div className="flight-readings">
            <div><small>{t.altitude}</small><b>{formatNumber(alt, 0, locale)} ft</b></div>
            <div><small>{t.groundSpeed}</small><b>{t.speed(formatNumber(speed * 1.852, 0, locale))}</b></div>
          </div>
          <p className="source">adsb.lol · {timeLabel(updatedAt)}{knownRoute && t.routeSource}</p>
        </div>
        <div className="route-actions">
          <button onClick={onLocate}><LocateFixed size={15}/>{t.find}</button>
          {knownRoute && <button onClick={onRoute}><Route size={15}/>{t.showTypical}</button>}
        </div>
      </>}
    </article>
  )
}
