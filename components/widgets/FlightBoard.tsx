'use client'

import { Fragment, useState } from 'react'
import { ChevronRight, MapPin, Plane, PlaneLanding, PlaneTakeoff } from 'lucide-react'
import { useAirportBoard } from '@/lib/hooks/useAirportBoard'
import { useFlightTracking } from '@/lib/hooks/useFlightTracking'
import { dateLabel, formatNumber, timeLabel } from '@/lib/display'
import { AIRPORTS, matchBoardFlight, scheduledRoute } from '@/lib/flightNavigation'
import { boardKey, expectedDay, gateLabel, localTime } from '@/lib/boardDisplay'
import type { AirportCode } from '@/lib/types/flights'
import type { FocusTarget } from '@/components/map/DenmarkMap'
import { WidgetSkeleton, WidgetError } from '@/components/ui/widget-state'

interface Props {
  onFocus: (target: FocusTarget) => void
  activeTarget: FocusTarget | null
  onClear: () => void
}

export function FlightBoard({ onFocus, activeTarget, onClear }: Props) {
  const selected = activeTarget?.kind === 'board' ? activeTarget.selection : null
  const [airport, setAirport] = useState<AirportCode>(
    selected?.airport ?? (activeTarget?.kind === 'point' && activeTarget.label || 'CPH'))
  const [direction, setDirection] = useState<'A' | 'D'>(selected?.direction ?? 'D')
  const [airborne, setAirborne] = useState(activeTarget?.kind === 'flight')
  const [query, setQuery] = useState('')
  const { live, now, loading } = useFlightTracking()
  const { data, isLoading, error } = useAirportBoard(airport, direction, !airborne)
  const board = data?.data
  const match = (text: string) => text.toLowerCase().replace(/\s/g, '').includes(query.toLowerCase().replace(/\s/g, ''))
  const planes = live?.aircraft.filter(a => {
    const route = a.routeMismatch ? null : a.route
    return match([a.callsign, route?.origin.iata, route?.destination.iata, route?.airline].join(' '))
  })
    .sort((a, b) => a.callsign.localeCompare(b.callsign, 'da')) ?? []
  const flights = board?.flights.filter(f => match([f.flightNo, f.city, f.airline, f.otherIata, ...f.flightAliases ?? []].join(' '))) ?? []
  const switchView = () => { setQuery(''); onClear() }
  const station = AIRPORTS[airport]
  return (
    <div className="detail-block flight-browser">
      <div className="segments" role="group" aria-label="Flyvisning">
        <button aria-pressed={!airborne} onClick={() => { switchView(); setAirborne(false) }}>Flytavle</button>
        <button aria-pressed={airborne} onClick={() => { switchView(); setAirborne(true) }}>
          I luften{live && ' · ' + live.aircraft.length}
        </button>
      </div>
      {!airborne && <>
        <div className="segments" role="group" aria-label="Lufthavn">
          {(Object.keys(AIRPORTS) as AirportCode[]).map(code =>
            <button key={code} aria-pressed={airport === code}
              onClick={() => { switchView(); setAirport(code) }}>{code}</button>)}
        </div>
        <button className="station-link" onClick={() => onFocus({
          kind: 'point', lon: station.lon, lat: station.lat, zoom: 12, label: airport,
        })}>
          <MapPin size={16}/>{station.name.split(' (')[0]}<ChevronRight size={16}/>
        </button>
        <div className="segments" role="group" aria-label="Retning">
          <button aria-pressed={direction === 'D'} onClick={() => { switchView(); setDirection('D') }}><PlaneTakeoff size={16}/>Afgange</button>
          <button aria-pressed={direction === 'A'} onClick={() => { switchView(); setDirection('A') }}><PlaneLanding size={16}/>Ankomster</button>
        </div>
      </>}
      <input type="search" className="road-select" placeholder={airborne ? 'Søg efter kaldesignal eller rute' : 'Søg efter flynummer eller by'}
        value={query} onChange={event => setQuery(event.target.value)} aria-label="Søg i fly" />
      {airborne ? (
        loading ? <WidgetSkeleton lines={5}/> : !live ? <WidgetError label="Flypositioner er utilgængelige" /> :
          <>
            <p className="source">ADS-B · Omkring Danmark · {timeLabel(live.updatedAt)}</p>
            {!planes.length && <p className="subtle">Ingen fly matcher søgningen</p>}
            {planes.map(a => <button key={a.id} className="map-list-row"
              aria-current={activeTarget?.kind === 'flight' && activeTarget.id === a.id || undefined}
              onClick={() => onFocus({ kind: 'flight', id: a.id, lat: a.lat, lon: a.lon })}>
              <Plane size={17} />
              <span>{a.callsign}<small>{a.route && !a.routeMismatch && a.route.origin.iata && a.route.destination.iata
                ? 'Typisk ' + a.route.origin.iata + ' → ' + a.route.destination.iata : 'ADS-B'}</small></span>
              <b>{formatNumber(a.alt)} ft</b><ChevronRight size={16}/>
            </button>)}
          </>
      ) : isLoading ? <WidgetSkeleton lines={4} /> : error || !board ?
        <WidgetError label="Flytavlen er ikke tilgængelig" /> :
        <>
          <p className="source">{airport} · {timeLabel(board.updatedAt)} dansk tid. Vælg et fly for at se det på kortet.</p>
          {!flights.length && <p className="subtle">{query ? 'Ingen fly matcher søgningen' : 'Ingen fly i tidsrummet'}</p>}
          {flights.map((flight, index) => {
            const selection = { airport, direction, flight }
            const key = boardKey(selection)
            const aircraft = matchBoardFlight(selection, live, now)
            const route = scheduledRoute(selection)
            const date = flight.scheduledDate
            const dayChange = expectedDay(flight)
            return (
              <Fragment key={key}>
                {(index === 0 || date !== flights[index - 1].scheduledDate) &&
                  <h4 className="list-day">{date ? <time dateTime={date}>{dateLabel(date)}</time> : 'Dato ikke oplyst'}</h4>}
                <button className="board-row" aria-current={selected && boardKey(selected) === key || undefined}
                  onClick={() => onFocus({ kind: 'board', selection })}>
                  <span>{(flight.delayed || dayChange) && <s>{localTime(flight.scheduled)}</s>}
                    <b className={flight.delayed ? 'delayed' : ''}>{localTime(flight.expected)}</b>
                  </span>
                  <span>{flight.city || flight.otherIata || 'Ikke oplyst'}
                    <small>{[flight.flightNo, flight.gate && gateLabel(selection) + ' ' + flight.gate].filter(Boolean).join(' · ')}</small>
                    {dayChange && <small>{dayChange}</small>}
                    {flight.status && <small>{flight.status}</small>}
                  </span>
                  {aircraft ? <b className="signal-tag">LIVE</b> : <small>{route ? 'Rute' : 'Lufthavn'}</small>}
                  <ChevronRight size={16}/>
                </button>
              </Fragment>
            )
          })}
        </>}
    </div>
  )
}
