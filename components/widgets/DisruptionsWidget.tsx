'use client'

import { useState } from 'react'
import { Bus, ChevronDown, ChevronRight, Construction, Ship, TrainFront } from 'lucide-react'
import { useDisruptions } from '@/lib/hooks/useDisruptions'
import { useRoadTraffic } from '@/lib/hooks/useRoadTraffic'
import { useVehicles } from '@/lib/hooks/useVehicles'
import { ROAD_CATEGORIES, VEHICLE_TYPES } from '@/lib/map/palette'
import { WidgetSkeleton, WidgetError } from '@/components/ui/widget-state'
import type { FocusTarget } from '@/components/map/DenmarkMap'
import { longDateLabel, timeLabel } from '@/lib/display'
import { vehicleResults } from '@/lib/list-navigation'
import { roadLocation } from '@/lib/roads'
import { placeAliases, roadTitle, vehicleName } from '@/lib/i18n/source'
import { useDanishSource, useLocale, useText } from '@/components/LocaleProvider'

interface Props {
  onFocus: (target: FocusTarget) => void
  activeTarget?: FocusTarget | null
}

const PAGE_SIZE = 60
const vehicleAliases = (name: string) => vehicleName(name, 'en') + ' ' + placeAliases(name)
// The mobile drawer can unmount on selection. Keep the filters only as long as that target lives.
const vehicleFilters = new WeakMap<FocusTarget, { query: string; type: string; limit: number }>()

export function DisruptionsWidget({ onFocus, activeTarget }: Props) {
  const locale = useLocale()
  const { transit: t, vehicleTypes } = useText()
  const [notices, setNotices] = useState(false)
  const [filters, setFilters] = useState(() =>
    (activeTarget && vehicleFilters.get(activeTarget)) || { query: '', type: '', limit: PAGE_SIZE })
  const { data, isLoading, error } = useVehicles(undefined, !notices)
  const feed = data?.data
  const { targets, total } = vehicleResults(notices ? [] : feed?.vehicles ?? [], filters, vehicleAliases)
  const count = t.count(total)

  return (
    <div className="detail-block">
      <div className="segments" role="group" aria-label={t.views}>
        <button type="button" aria-pressed={!notices} onClick={() => setNotices(false)}>{t.vehicles}</button>
        <button type="button" aria-pressed={notices} onClick={() => setNotices(true)}>{t.notices}</button>
      </div>
      {notices ? <Notices /> : isLoading ? <WidgetSkeleton lines={5} /> : error || !feed ?
        <WidgetError label={t.unavailable} /> :
        <>
          <p className="source">{t.source(timeLabel(feed.updatedAt))}</p>
          {feed.partial && <p className="attention">{feed.railAvailable === false ? t.railMissing :
            feed.roadAvailable === false ? t.busMissing : t.someMissing}</p>}
          {feed.capped && <p className="subtle">{t.capped}</p>}
          <input type="search" className="road-select" placeholder={t.search}
            aria-label={t.search} value={filters.query}
            onChange={event => setFilters({ ...filters, query: event.target.value, limit: PAGE_SIZE })} />
          <select className="road-select" aria-label={t.filter} value={filters.type}
            onChange={event => setFilters({ ...filters, type: event.target.value, limit: PAGE_SIZE })}>
            <option value="">{t.all}</option>
            {VEHICLE_TYPES.map(({ type }) =>
              (type === filters.type || feed.vehicles.some(v => v.type === type)) &&
              <option key={type} value={type}>{vehicleTypes[type]}</option>
            )}
          </select>
          <p className="subtle" role="status">{total ? (targets.length < total ? t.showing(targets.length, count) : count) :
            filters.query.trim() || filters.type ? t.noMatch : t.noPositions}</p>
          {targets.map(target => (
            <button type="button" key={target.jid} className="map-list-row"
              aria-current={activeTarget?.kind === 'vehicle' && activeTarget.jid === target.jid || undefined}
              onClick={() => {
                vehicleFilters.set(target, filters)
                onFocus(target)
              }}>
              {target.type === 'ferry' ? <Ship size={17}/> : target.type === 'bus' ? <Bus size={17} /> : <TrainFront size={17} />}
              <span>{vehicleName(target.name, locale) || t.unknownLine}<small>{vehicleTypes[target.type]} · {target.destination ? t.towards(target.destination) : t.unknownDestination}</small></span>
              <ChevronRight size={16} />
            </button>
          ))}
          {targets.length < total && <button type="button" className="text-action"
            onClick={() => setFilters({ ...filters, limit: filters.limit + PAGE_SIZE })}>{t.more}</button>}
        </>
      }
    </div>
  )
}

function Notices() {
  const locale = useLocale()
  const { transit: t, inDanish } = useText()
  const danish = useDanishSource()
  const { data, isLoading, error } = useDisruptions()
  if (isLoading) return <WidgetSkeleton lines={4} />
  if (error || !data?.data) return <WidgetError label={t.noticesUnavailable} />
  const { disruptions, partial, capped } = data.data
  return (
    <>
      <p className="source">{t.noticesSource(timeLabel(data.updatedAt))}{danish && ' · ' + inDanish}</p>
      {partial && <p className="attention">{t.noticesPartial}</p>}
      {capped && <p className="subtle">{t.noticesCapped}</p>}
      {!disruptions.length && !partial && <p className="subtle">{t.noNotices}</p>}
      {disruptions.map(d =>
        <details key={d.id} className="notice">
          <summary>
            {d.type === 'bus' || /bus/i.test(d.company) ? <Bus size={17}/> : <TrainFront size={17}/>}
            <span lang={danish}>{d.head}<small lang={danish && 'en'}>{[d.company, d.end && t.until(longDateLabel(d.end, locale))].filter(Boolean).join(' · ')}</small></span>
            <ChevronDown size={16}/>
          </summary>
          <p lang={d.text ? danish : undefined}>{d.text || t.noDetails}</p>
        </details>
      )}
    </>
  )
}

export function RoadWidget({ onFocus, activeTarget }: Props) {
  const locale = useLocale()
  const danish = useDanishSource()
  const { roads: t, roadCategories, inDanish } = useText()
  const { data, error, isLoading } = useRoadTraffic()
  const [filter, setFilter] = useState('')
  const [query, setQuery] = useState('')
  if (isLoading) return <WidgetSkeleton lines={5} />
  if (error || !data?.data) return <WidgetError label={t.unavailable} />
  const { features, partial, unavailableCategories } = data.data
  const needle = query.trim().toLocaleLowerCase('da-DK')
  const events = features.filter(({ properties: p }) =>
    p && (!filter || p.category === filter) &&
    (!needle || [p.header, p.title, roadTitle(p.title, 'en').text, placeAliases(p.kommune), p.direction].join(' ').toLocaleLowerCase('da-DK').includes(needle)))
  return (
    <div className="detail-block">
      <p className="source">{t.source(timeLabel(data.updatedAt))}{danish && ' · ' + inDanish}</p>
      {partial && <p className="attention">{t.partial}</p>}
      <input type="search" className="road-select" placeholder={t.search} aria-label={t.searchLabel}
        value={query} onChange={event => setQuery(event.target.value)} />
      <select className="road-select" value={filter} onChange={e => setFilter(e.target.value)} aria-label={t.filter}>
        <option value="">{t.all(features.length)}</option>
        {ROAD_CATEGORIES.map(c => {
          const unavailable = unavailableCategories?.includes(c.category)
          return <option key={c.category} value={c.category} disabled={unavailable}>
            {roadCategories[c.category]} ({unavailable ? t.unknown : features.filter(f => f.properties?.category === c.category).length})
          </option>
        })}
      </select>
      {!events.length && <p className="subtle">{needle ? t.noMatch : partial ? t.noneAvailable : t.none}</p>}
      {events.map(f => {
        const { category, title, header, kommune, direction, featureId } = f.properties
        const [lon, lat] = f.geometry.coordinates
        const type = roadTitle(title, locale)
        return (
          <button key={`${category}-${featureId}`} className="road-row"
            aria-current={activeTarget?.kind === 'road' && activeTarget.props.featureId === featureId && activeTarget.props.category === category || undefined}
            onClick={() => onFocus({ kind: 'road', lon, lat, props: { category, featureId } })}>
            <Construction size={17} />
            <span lang={danish}>{roadLocation({ header, title, kommune }, locale)}<small><span><span lang={danish && (type.lang ?? 'en')}>{type.text}</span>{type.text && direction && ' · '}{direction}</span></small></span>
            <ChevronRight size={16}/>
          </button>
        )
      })}
    </div>
  )
}
