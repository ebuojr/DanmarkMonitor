'use client'

import { Fragment, useState } from 'react'
import { ChevronRight, ExternalLink, MapPin, Plane, PlaneLanding, PlaneTakeoff } from 'lucide-react'
import { useAirportBoard } from '@/lib/hooks/useAirportBoard'
import { useFlightTracking } from '@/lib/hooks/useFlightTracking'
import { dateLabel, formatNumber, timeLabel } from '@/lib/display'
import { AIRPORTS, matchBoardFlight, scheduledRoute } from '@/lib/flightNavigation'
import { boardKey, expectedDay, gateLabel, localTime } from '@/lib/boardDisplay'
import { airborneFlights } from '@/lib/airborneFlights'
import type { AirportCode, FlightsResponse } from '@/lib/types/flights'
import type { FocusTarget } from '@/components/map/DenmarkMap'
import { WidgetSkeleton, WidgetError } from '@/components/ui/widget-state'
import { cityName, flightStatus, placeAliases, placeName } from '@/lib/i18n/source'
import { useLocale, useText } from '@/components/LocaleProvider'

interface Props {
  onFocus: (target: FocusTarget) => void
  activeTarget: FocusTarget | null
  onClear: () => void
}

// These airports turn away requests from our server. Aircraft already in the air
// stand in for the board, and the airport's own page has the full timetable.
const CITIES: Record<'CPH' | 'AAL' | 'EBJ', string> = { CPH: 'København', AAL: 'Aalborg', EBJ: 'Esbjerg' }

export function AirborneBoard({ airport, direction, live, now, loading, activeTarget, onFocus }: {
  airport: 'CPH' | 'AAL' | 'EBJ'
  direction: 'A' | 'D'
  live: FlightsResponse['data']
  now: number
  loading?: boolean
  activeTarget?: FocusTarget | null
  onFocus: (target: FocusTarget) => void
}) {
  const locale = useLocale()
  const t = useText().flights
  const Icon = direction === 'D' ? PlaneTakeoff : PlaneLanding
  const flights = live ? airborneFlights(live.aircraft, airport, direction, now) : []
  return <>
    <p className="subtle">{t.nearNote[direction](cityName(CITIES[airport], locale))}</p>
    {airport === 'EBJ' && <p className="subtle">{t.ebjNote}</p>}
    {loading ? <WidgetSkeleton lines={4}/> : !live ? <WidgetError label={t.positionsUnavailable}/> : <>
      <p className="source">{t.nearSource(timeLabel(live.updatedAt))}</p>
      {!flights.length && <p className="subtle">{t.nearNone[direction]}</p>}
      {flights.map(({ aircraft: a, iata, city, km, landing }) => <button key={a.id} className="map-list-row"
        aria-current={activeTarget?.kind === 'flight' && activeTarget.id === a.id || undefined}
        onClick={() => onFocus({ kind: 'flight', id: a.id, lat: a.lat, lon: a.lon, board: { airport, direction } })}>
        <Icon size={17}/>
        <span>{cityName(city, locale)}<small>{[a.callsign, iata].filter(Boolean).join(' · ')}</small></span>
        <b>{landing === undefined ? t.nearAway(formatNumber(km, 0, locale)) : landing ? t.nearAbout(timeLabel(landing)) : t.nearSoon}</b>
        <ChevronRight size={16}/>
      </button>)}
    </>}
    <a className="map-list-row" href={t.nearUrl[airport][direction]} target="_blank" rel="noopener noreferrer">
      <span>{t.nearOpen[direction](new URL(t.nearUrl[airport][direction]).hostname.replace('www.', ''))}</span><ExternalLink size={16}/>
    </a>
  </>
}

export function FlightBoard({ onFocus, activeTarget, onClear }: Props) {
  const locale = useLocale()
  const t = useText().flights
  const selected = activeTarget?.kind === 'board' ? activeTarget.selection : null
  const listed = activeTarget?.kind === 'flight' ? activeTarget.board : undefined
  const [airport, setAirport] = useState<AirportCode>(
    selected?.airport ?? listed?.airport ?? (activeTarget?.kind === 'point' && activeTarget.label || 'BLL'))
  const [direction, setDirection] = useState<'A' | 'D'>(selected?.direction ?? listed?.direction ?? 'D')
  const [airborne, setAirborne] = useState(activeTarget?.kind === 'flight' && !listed)
  const [query, setQuery] = useState('')
  const { live, now, loading } = useFlightTracking()
  const { data, isLoading, error } = useAirportBoard(airport, direction, !airborne)
  const board = data?.data
  const fallback = error && (airport === 'CPH' || airport === 'AAL' || airport === 'EBJ') ? airport : null
  const match = (text: string) => text.toLowerCase().replace(/\s/g, '').includes(query.toLowerCase().replace(/\s/g, ''))
  const planes = live?.aircraft.filter(a => {
    const route = a.routeMismatch ? null : a.route
    return match([a.callsign, route?.origin.iata, route?.destination.iata, route?.airline].join(' '))
  })
    .sort((a, b) => a.callsign.localeCompare(b.callsign, 'da')) ?? []
  const flights = board?.flights.filter(f => match([f.flightNo, placeAliases(f.city), f.airline, f.otherIata, ...f.flightAliases ?? []].join(' '))) ?? []
  const switchView = () => { setQuery(''); onClear() }
  const station = AIRPORTS[airport]
  return (
    <div className="detail-block flight-browser">
      <div className="segments" role="group" aria-label={t.views}>
        <button aria-pressed={!airborne} onClick={() => { switchView(); setAirborne(false) }}>{t.board}</button>
        <button aria-pressed={airborne} onClick={() => { switchView(); setAirborne(true) }}>
          {t.airborne}{live && ' · ' + live.aircraft.length}
        </button>
      </div>
      {!airborne && <>
        <div className="segments" role="group" aria-label={t.airport}>
          {(Object.keys(AIRPORTS) as AirportCode[]).map(code =>
            <button key={code} aria-pressed={airport === code}
              onClick={() => { switchView(); setAirport(code) }}>{code}</button>)}
        </div>
        <button className="station-link" onClick={() => onFocus({
          kind: 'point', lon: station.lon, lat: station.lat, zoom: 12, label: airport,
        })}>
          <MapPin size={16}/>{placeName(station.name, locale).split(' (')[0]}<ChevronRight size={16}/>
        </button>
        <div className="segments" role="group" aria-label={t.direction}>
          <button aria-pressed={direction === 'D'} onClick={() => { switchView(); setDirection('D') }}><PlaneTakeoff size={16}/>{t.departures}</button>
          <button aria-pressed={direction === 'A'} onClick={() => { switchView(); setDirection('A') }}><PlaneLanding size={16}/>{t.arrivals}</button>
        </div>
      </>}
      {(airborne || !fallback) && <input type="search" className="road-select" placeholder={airborne ? t.searchLive : t.searchBoard}
        value={query} onChange={event => setQuery(event.target.value)} aria-label={t.searchLabel} />}
      {airborne ? (
        loading ? <WidgetSkeleton lines={5}/> : !live ? <WidgetError label={t.positionsUnavailable} /> :
          <>
            <p className="source">{t.liveSource(timeLabel(live.updatedAt))}</p>
            {!planes.length && <p className="subtle">{t.noMatch}</p>}
            {planes.map(a => <button key={a.id} className="map-list-row"
              aria-current={activeTarget?.kind === 'flight' && activeTarget.id === a.id || undefined}
              onClick={() => onFocus({ kind: 'flight', id: a.id, lat: a.lat, lon: a.lon })}>
              <Plane size={17} />
              <span>{a.callsign}<small>{a.route && !a.routeMismatch && a.route.origin.iata && a.route.destination.iata
                ? t.typical + a.route.origin.iata + ' → ' + a.route.destination.iata : 'ADS-B'}</small></span>
              <b>{formatNumber(a.alt, 0, locale)} ft</b><ChevronRight size={16}/>
            </button>)}
          </>
      ) : fallback ?
        <AirborneBoard airport={fallback} direction={direction} live={live} now={now} loading={loading}
          activeTarget={activeTarget} onFocus={onFocus}/>
      : isLoading ? <WidgetSkeleton lines={4} /> : error || !board ?
        <WidgetError label={t.boardUnavailable} /> :
        <>
          {airport === 'EBJ' && <p className="subtle">{t.ebjNote}</p>}
          <p className="source">{t.boardSource(airport, timeLabel(board.updatedAt))}</p>
          {!flights.length && <p className="subtle">{query ? t.noMatch : t.none}</p>}
          {flights.map((flight, index) => {
            const selection = { airport, direction, flight }
            const key = boardKey(selection)
            const aircraft = matchBoardFlight(selection, live, now)
            const route = scheduledRoute(selection)
            const date = flight.scheduledDate
            const dayChange = expectedDay(flight, locale)
            return (
              <Fragment key={key}>
                {(index === 0 || date !== flights[index - 1].scheduledDate) &&
                  <h4 className="list-day">{date ? <time dateTime={date}>{dateLabel(date, locale)}</time> : t.noDate}</h4>}
                <button className="board-row" aria-current={selected && boardKey(selected) === key || undefined}
                  onClick={() => onFocus({ kind: 'board', selection })}>
                  <span>{(flight.delayed || dayChange) && <s>{localTime(flight.scheduled)}</s>}
                    <b className={flight.delayed ? 'delayed' : ''}>{localTime(flight.expected)}</b>
                  </span>
                  <span>{placeName(flight.city, locale) || flight.otherIata || t.notGiven}
                    <small>{[flight.flightNo, flight.gate && gateLabel(selection, locale) + ' ' + flight.gate].filter(Boolean).join(' · ')}</small>
                    {dayChange && <small>{dayChange}</small>}
                    {flight.status && <small>{flightStatus(flight.status, locale)}</small>}
                  </span>
                  {aircraft ? <b className="signal-tag">LIVE</b> : <small>{route ? t.route : t.airport}</small>}
                  <ChevronRight size={16}/>
                </button>
              </Fragment>
            )
          })}
        </>}
    </div>
  )
}
