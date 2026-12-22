'use client'

import { useState } from 'react'
import { Bus, ChevronDown, ChevronRight, Construction, Ship, TrainFront } from 'lucide-react'
import { useDisruptions } from '@/lib/hooks/useDisruptions'
import { useRoadTraffic } from '@/lib/hooks/useRoadTraffic'
import { useVehicles } from '@/lib/hooks/useVehicles'
import { ROAD_CATEGORIES, VEHICLE_TYPES } from '@/lib/map/palette'
import { WidgetSkeleton, WidgetError } from '@/components/ui/widget-state'
import type { FocusTarget } from '@/components/map/DenmarkMap'
import { timeLabel } from '@/lib/display'
import { vehicleResults } from '@/lib/list-navigation'
import { roadLocation } from '@/lib/roads'

interface Props {
  onFocus: (target: FocusTarget) => void
  activeTarget?: FocusTarget | null
}

const PAGE_SIZE = 60
const vehicleLabels = Object.fromEntries(VEHICLE_TYPES.map(({ type, label }) => [type, label]))
// The mobile drawer can unmount on selection. Keep the filters only as long as that target lives.
const vehicleFilters = new WeakMap<FocusTarget, { query: string; type: string; limit: number }>()

export function DisruptionsWidget({ onFocus, activeTarget }: Props) {
  const [notices, setNotices] = useState(false)
  const [filters, setFilters] = useState(() =>
    (activeTarget && vehicleFilters.get(activeTarget)) || { query: '', type: '', limit: PAGE_SIZE })
  const { data, isLoading, error } = useVehicles(undefined, !notices)
  const feed = data?.data
  const { targets, total } = vehicleResults(notices ? [] : feed?.vehicles ?? [], filters)
  const count = total === 1 ? '1 køretøj' : `${total} køretøjer`

  return (
    <div className="detail-block">
      <div className="segments" role="group" aria-label="Kollektiv trafik">
        <button type="button" aria-pressed={!notices} onClick={() => setNotices(false)}>Køretøjer</button>
        <button type="button" aria-pressed={notices} onClick={() => setNotices(true)}>Trafikmeldinger</button>
      </div>
      {notices ? <Notices /> : isLoading ? <WidgetSkeleton lines={5} /> : error || !feed ?
        <WidgetError label="Køretøjernes positioner er ikke tilgængelige lige nu" /> :
        <>
          <p className="source">Rejseplanen · Beregnede positioner kl. {timeLabel(feed.updatedAt)}</p>
          {feed.partial && <p className="attention">{feed.railAvailable === false ? 'Togdata mangler.' :
            feed.roadAvailable === false ? 'Busdata mangler.' : 'Nogle positioner mangler.'}</p>}
          {feed.capped && <p className="subtle">Rejseplanen viser kun et udvalg af køretøjer.</p>}
          <input type="search" className="road-select" placeholder="Søg på linje eller destination"
            aria-label="Søg på linje eller destination" value={filters.query}
            onChange={event => setFilters({ ...filters, query: event.target.value, limit: PAGE_SIZE })} />
          <select className="road-select" aria-label="Filtrer efter køretøjstype" value={filters.type}
            onChange={event => setFilters({ ...filters, type: event.target.value, limit: PAGE_SIZE })}>
            <option value="">Alle køretøjer</option>
            {VEHICLE_TYPES.map(({ type, label }) =>
              (type === filters.type || feed.vehicles.some(v => v.type === type)) &&
              <option key={type} value={type}>{label}</option>
            )}
          </select>
          <p className="subtle" role="status">{total ? (targets.length < total ? `Viser ${targets.length} af ${count}` : count) :
            filters.query.trim() || filters.type ? 'Ingen matchende køretøjer' : 'Ingen tilgængelige positioner'}</p>
          {targets.map(target => (
            <button type="button" key={target.jid} className="map-list-row"
              aria-current={activeTarget?.kind === 'vehicle' && activeTarget.jid === target.jid || undefined}
              onClick={() => {
                vehicleFilters.set(target, filters)
                onFocus(target)
              }}>
              {target.type === 'ferry' ? <Ship size={17}/> : target.type === 'bus' ? <Bus size={17} /> : <TrainFront size={17} />}
              <span>{target.name || 'Ukendt linje'}<small>{vehicleLabels[target.type]} · {target.destination ? 'Mod ' + target.destination : 'Ukendt destination'}</small></span>
              <ChevronRight size={16} />
            </button>
          ))}
          {targets.length < total && <button type="button" className="text-action"
            onClick={() => setFilters({ ...filters, limit: filters.limit + PAGE_SIZE })}>Vis flere køretøjer</button>}
        </>
      }
    </div>
  )
}

function Notices() {
  const { data, isLoading, error } = useDisruptions()
  if (isLoading) return <WidgetSkeleton lines={4} />
  if (error || !data?.data) return <WidgetError label="Trafikmeldinger er ikke tilgængelige" />
  const { disruptions, partial, capped } = data.data
  return (
    <>
      <p className="source">Rejseplanen · Hentet {timeLabel(data.updatedAt)}</p>
      {partial && <p className="attention">Kun nogle trafikmeldinger er tilgængelige.</p>}
      {capped && <p className="subtle">Der vises et udvalg af meldinger.</p>}
      {!disruptions.length && !partial && <p className="subtle">Ingen aktuelle trafikmeldinger</p>}
      {disruptions.map(d =>
        <details key={d.id} className="notice">
          <summary>
            {d.type === 'bus' || /bus/i.test(d.company) ? <Bus size={17}/> : <TrainFront size={17}/>}
            <span>{d.head}<small>{[d.company, d.end && 'Til ' + d.end].filter(Boolean).join(' · ')}</small></span>
            <ChevronDown size={16}/>
          </summary>
          <p>{d.text || 'Ingen yderligere oplysninger'}</p>
        </details>
      )}
    </>
  )
}

export function RoadWidget({ onFocus, activeTarget }: Props) {
  const { data, error, isLoading } = useRoadTraffic()
  const [filter, setFilter] = useState('')
  const [query, setQuery] = useState('')
  if (isLoading) return <WidgetSkeleton lines={5} />
  if (error || !data?.data) return <WidgetError label="Vejmeldinger er ikke tilgængelige" />
  const { features, partial, unavailableCategories } = data.data
  const needle = query.trim().toLocaleLowerCase('da-DK')
  const events = features.filter(({ properties: p }) =>
    p && (!filter || p.category === filter) &&
    (!needle || [p.header, p.title, p.kommune, p.direction].join(' ').toLocaleLowerCase('da-DK').includes(needle)))
  return (
    <div className="detail-block">
      <p className="source">Vejdirektoratet · Hentet {timeLabel(data.updatedAt)}</p>
      {partial && <p className="attention">Nogle kategorier kunne ikke hentes.</p>}
      <input type="search" className="road-select" placeholder="Søg efter vej eller kommune" aria-label="Søg i vejmeldinger"
        value={query} onChange={event => setQuery(event.target.value)} />
      <select className="road-select" value={filter} onChange={e => setFilter(e.target.value)} aria-label="Filtrer vejmeldinger">
        <option value="">Alle vejmeldinger ({features.length})</option>
        {ROAD_CATEGORIES.map(c => {
          const unavailable = unavailableCategories?.includes(c.category)
          return <option key={c.category} value={c.category} disabled={unavailable}>
            {c.label} ({unavailable ? 'ukendt' : features.filter(f => f.properties?.category === c.category).length})
          </option>
        })}
      </select>
      {!events.length && <p className="subtle">{needle ? 'Ingen matchende vejmeldinger' : partial ? 'Ingen meldinger i de tilgængelige data' : 'Ingen aktuelle meldinger i denne kategori'}</p>}
      {events.map(f => {
        const { category, title, header, kommune, direction, featureId } = f.properties
        const [lon, lat] = f.geometry.coordinates
        return (
          <button key={`${category}-${featureId}`} className="road-row"
            aria-current={activeTarget?.kind === 'road' && activeTarget.props.featureId === featureId && activeTarget.props.category === category || undefined}
            onClick={() => onFocus({ kind: 'road', lon, lat, props: { category, featureId } })}>
            <Construction size={17} />
            <span>{roadLocation({ header, title, kommune })}<small>{[title, direction].filter(Boolean).join(' · ')}</small></span>
            <ChevronRight size={16}/>
          </button>
        )
      })}
    </div>
  )
}
