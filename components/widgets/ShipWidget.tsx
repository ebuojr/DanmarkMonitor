'use client'

import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import type { FocusTarget } from '@/components/map/DenmarkMap'
import { WidgetError, WidgetSkeleton } from '@/components/ui/widget-state'
import { useShips } from '@/lib/hooks/useShips'
import { dateLabel, timeLabel } from '@/lib/display'
import { knotsLabel, SHIP_TYPES, shipType } from '@/lib/ships'

interface Props {
  onFocus: (target: FocusTarget) => void
  activeTarget?: FocusTarget | null
}
const PAGE_SIZE = 60

export function ShipWidget({ onFocus, activeTarget }: Props) {
  const { ships, moment, live, updatedAt, credits, error, loading } = useShips(true, 30_000)
  const [query, setQuery] = useState('')
  const [type, setType] = useState('')
  const [limit, setLimit] = useState(PAGE_SIZE)
  if (loading) return <WidgetSkeleton lines={6}/>
  if (error && !ships.length) return <WidgetError label="Skibsdata er ikke tilgængelige lige nu"/>
  const needle = query.trim().toLocaleLowerCase('da-DK')
  const found = ships.filter(s => (!type || s.type === type) &&
    (!needle || (s.name + ' ' + s.to).toLocaleLowerCase('da-DK').includes(needle)))
  const sailing = ships.filter(s => s.course != null).length
  return (
    <div className="detail-block">
      <div className="ship-replay">
        {live ? <>
          <b className="ship-live"><i aria-hidden/>Live · hentet kl. {timeLabel(updatedAt)}</b>
          <p>Positionerne kommer fra kystmyndigheder og frivillige modtagere og er typisk få minutter gamle. Der kan være huller i dækningen. Må ikke bruges til navigation.</p>
        </> : <>
          <b>Optagelse fra {dateLabel(moment ?? '')} kl. {timeLabel(moment)}</b>
          <p>De aktuelle positioner kan ikke hentes lige nu. Kortet viser i stedet en optaget dag fra Søfartsstyrelsen på samme klokkeslæt.</p>
        </>}
      </div>
      <p className="subtle">{ships.length} skibe · {sailing} sejler</p>
      <input type="search" className="road-select" placeholder="Søg på skib eller destination" aria-label="Søg på skib eller destination"
        value={query} onChange={event => { setQuery(event.target.value); setLimit(PAGE_SIZE) }}/>
      <select className="road-select" aria-label="Filtrer efter skibstype" value={type}
        onChange={event => { setType(event.target.value); setLimit(PAGE_SIZE) }}>
        <option value="">Alle skibe</option>
        {SHIP_TYPES.map(t => <option key={t.type} value={t.type}>{t.label} ({ships.filter(s => s.type === t.type).length})</option>)}
      </select>
      {!found.length && <p className="subtle" role="status">Ingen matchende skibe</p>}
      {found.slice(0, limit).map(s => (
        <button type="button" key={s.id} className="map-list-row ship-row"
          aria-current={activeTarget?.kind === 'ship' && activeTarget.id === s.id || undefined}
          onClick={() => onFocus({ kind: 'ship', id: s.id, lon: s.lon, lat: s.lat })}>
          <i aria-hidden style={{ background: shipType(s.type).color }}/>
          <span>{s.name}<small>{[shipType(s.type).label, s.length ? s.length + ' m' : '', s.to && 'Mod ' + s.to].filter(Boolean).join(' · ')}</small></span>
          <b>{knotsLabel(s.knots)}</b><ChevronRight size={16}/>
        </button>
      ))}
      {found.length > limit && <button type="button" className="text-action" onClick={() => setLimit(limit + PAGE_SIZE)}>Vis flere skibe</button>}
      <p className="source">Rejseplanens færger ses i realtid under Tog &amp; bus. Fritidsbåde og militære skibe er udeladt.
</p>
      {live && <p className="source">{[...new Set(Object.values(credits ?? {}))].join(' ')}</p>}
    </div>
  )
}
