'use client'

import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import type { FocusTarget } from '@/components/map/DenmarkMap'
import { WidgetError, WidgetSkeleton } from '@/components/ui/widget-state'
import { useShips } from '@/lib/hooks/useShips'
import { dateLabel, timeLabel } from '@/lib/display'
import { knotsLabel, SHIP_TYPES, shipName, shipType } from '@/lib/ships'
import { useLocale, useText } from '@/components/LocaleProvider'

interface Props {
  onFocus: (target: FocusTarget) => void
  activeTarget?: FocusTarget | null
}
const PAGE_SIZE = 60

export function ShipWidget({ onFocus, activeTarget }: Props) {
  const locale = useLocale()
  const { ships: t, shipTypes } = useText()
  const { ships, moment, live, updatedAt, credits, error, loading } = useShips(true, 30_000)
  const [query, setQuery] = useState('')
  const [type, setType] = useState('')
  const [limit, setLimit] = useState(PAGE_SIZE)
  if (loading) return <WidgetSkeleton lines={6}/>
  if (error && !ships.length) return <WidgetError label={t.unavailable}/>
  const needle = query.trim().toLocaleLowerCase('da-DK')
  const found = ships.filter(s => (!type || s.type === type) &&
    (!needle || (s.name + ' ' + shipName(s.name, 'en') + ' ' + s.to).toLocaleLowerCase('da-DK').includes(needle)))
  const sailing = ships.filter(s => s.course != null).length
  return (
    <div className="detail-block">
      <div className="ship-replay">
        {live ? <>
          <b className="ship-live"><i aria-hidden/>{t.live(timeLabel(updatedAt))}</b>
          <p>{t.liveNote}</p>
        </> : <>
          <b>{t.recording(dateLabel(moment ?? '', locale), timeLabel(moment))}</b>
          <p>{t.recordingNote}</p>
        </>}
      </div>
      <p className="subtle">{t.count(ships.length, sailing)}</p>
      <input type="search" className="road-select" placeholder={t.search} aria-label={t.search}
        value={query} onChange={event => { setQuery(event.target.value); setLimit(PAGE_SIZE) }}/>
      <select className="road-select" aria-label={t.filter} value={type}
        onChange={event => { setType(event.target.value); setLimit(PAGE_SIZE) }}>
        <option value="">{t.all}</option>
        {SHIP_TYPES.map(({ type }) => <option key={type} value={type}>{shipTypes[type]} ({ships.filter(s => s.type === type).length})</option>)}
      </select>
      {!found.length && <p className="subtle" role="status">{t.noMatch}</p>}
      {found.slice(0, limit).map(s => (
        <button type="button" key={s.id} className="map-list-row ship-row"
          aria-current={activeTarget?.kind === 'ship' && activeTarget.id === s.id || undefined}
          onClick={() => onFocus({ kind: 'ship', id: s.id, lon: s.lon, lat: s.lat })}>
          <i aria-hidden style={{ background: shipType(s.type).color }}/>
          <span>{shipName(s.name, locale)}<small>{[shipTypes[shipType(s.type).type], s.length ? s.length + ' m' : '', s.to && t.towards(s.to)].filter(Boolean).join(' · ')}</small></span>
          <b>{knotsLabel(s.knots, locale)}</b><ChevronRight size={16}/>
        </button>
      ))}
      {found.length > limit && <button type="button" className="text-action" onClick={() => setLimit(limit + PAGE_SIZE)}>{t.more}</button>}
      <p className="source">{t.note}</p>
      {live && <p className="source">{[...new Set(Object.values(credits ?? {}))].join(' ')}</p>}
    </div>
  )
}
