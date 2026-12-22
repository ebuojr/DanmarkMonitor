'use client'

import { useState } from 'react'
import { ChevronRight, Sun, Wind } from 'lucide-react'
import type { FocusTarget } from '@/components/map/DenmarkMap'
import { SOLAR_PARKS_GEOJSON } from '@/lib/data/solar-parks'
import { WIND_TURBINES_GEOJSON } from '@/lib/data/wind-turbines'
import { useEnergy } from '@/lib/hooks/useEnergy'
import { formatNumber, timeLabel } from '@/lib/display'
import { energySites } from '@/lib/list-navigation'
import { WidgetError, WidgetSkeleton } from '@/components/ui/widget-state'
import { PriceWidget } from './PriceWidget'

const COUNTRIES: Record<string, string> = {
  NL: 'Nederlandene', SE: 'Sverige', DE: 'Tyskland', NO: 'Norge', GB: 'Storbritannien',
}

interface Props {
  initialZone: 'dk1' | 'dk2'
  onFocus: (target: FocusTarget) => void
  activeTarget?: FocusTarget | null
}

type View = 'price' | 'production' | 'turbine' | 'solar'
const siteQueries = new WeakMap<FocusTarget, string>()

export function EnergyWidget({ onFocus, activeTarget, initialZone }: Props) {
  const [view, setView] = useState<View>(
    activeTarget?.kind === 'turbine' || activeTarget?.kind === 'solar' ? activeTarget.kind : 'price')
  const [query, setQuery] = useState(() => (activeTarget && siteQueries.get(activeTarget)) || '')
  const wind = view === 'turbine'
  const sites = view === 'price' || view === 'production' ? [] :
    energySites(view, wind ? WIND_TURBINES_GEOJSON.features : SOLAR_PARKS_GEOJSON.features, query)
  const searchLabel = wind ? 'Søg efter vindpark' : 'Søg efter solpark'

  function show(next: View) {
    if (next !== view) setQuery('')
    setView(next)
  }

  return (
    <div className="detail-block">
      <div className="segments energy-segments" role="group" aria-label="El og energi">
        <button type="button" aria-pressed={view === 'price'} onClick={() => show('price')}>Elpriser</button>
        <button type="button" aria-pressed={view === 'production'} onClick={() => show('production')}>Produktion</button>
        <button type="button" aria-pressed={wind} onClick={() => show('turbine')}>Vindparker</button>
        <button type="button" aria-pressed={view === 'solar'} onClick={() => show('solar')}>Solparker</button>
      </div>
      {view === 'price' ? <PriceWidget key={initialZone} initialZone={initialZone} /> : view === 'production' ? <Production /> : <>
        <input type="search" className="road-select" placeholder={searchLabel} aria-label={searchLabel}
          value={query} onChange={event => setQuery(event.target.value)} />
        <p className="source">Kapacitet i MW · {wind ? 'Energistyrelsen, Vindmølleindustrien og 4C Offshore' : '© OpenStreetMap-bidragydere'}</p>
        {!sites.length && <p className="subtle" role="status">Ingen matchende parker</p>}
        {sites.map(target => {
          const { name, capacity_mw, year } = target.props
          const turbines = target.kind === 'turbine' ? target.props.turbines : 0
          const details = [wind ? 'Vindpark' : 'Solpark', turbines > 0 && (turbines === 1 ? '1 mølle' : turbines + ' møller'), year]
          return (
            <button type="button" key={name} className="map-list-row"
              aria-current={activeTarget?.kind === target.kind && activeTarget.props.name === name || undefined}
              onClick={() => {
                siteQueries.set(target, query)
                onFocus(target)
              }}>
              {wind ? <Wind size={17} /> : <Sun size={17} />}
              <span>{name}<small>{details.filter(Boolean).join(' · ')}</small></span>
              <b>{formatNumber(capacity_mw, Number.isInteger(capacity_mw) ? 0 : 1)} MW</b>
              <ChevronRight size={16} />
            </button>
          )
        })}
      </>}
    </div>
  )
}

function Production() {
  const { data: response, error, isLoading } = useEnergy()
  if (isLoading) return <WidgetSkeleton lines={5} />
  if (error || !response?.data) return <WidgetError label="Elproduktion er ikke tilgængelig lige nu" />
  const { production, exchange, co2, windOffshore, windOnshore, updatedAt, partial } = response.data
  const sources = [
    { label: 'Havvind', value: windOffshore, color: '#138dac' },
    { label: 'Landvind', value: windOnshore, color: '#1bb69a' },
    { label: 'Sol', value: production.solar, color: '#ffb631' },
    { label: 'Værker under 100 MW', value: production.smallPlants, color: '#8497b5' },
    { label: 'Værker fra 100 MW', value: production.largePlants, color: '#586e94' },
  ]
  return (
    <>
      <h3>Dansk elproduktion</h3>
      <div className="large-reading">{formatNumber(production.total)} <small>MW</small></div>
      <div className="power-bar" aria-hidden>
        {sources.map(s => s.value != null && s.value > 0 && <span key={s.label} style={{ flex: s.value, backgroundColor: s.color }} />)}
      </div>
      {sources.map(s => <div key={s.label} className="fact-row">
        <i style={{ backgroundColor: s.color }}/>{s.label}<b>{formatNumber(s.value)} MW</b>
      </div>)}
      <div className="fact-row">CO₂-intensitet<b>{formatNumber(co2)} g/kWh</b></div>
      <h3>Udveksling med udlandet</h3>
      {exchange.flows.map(flow => (
        <div className="fact-row" key={flow.label}>{COUNTRIES[flow.label] ?? flow.label}
          <b>{flow.mw >= 0 ? 'Ind' : 'Ud'} · {formatNumber(Math.abs(flow.mw))} MW</b>
        </div>
      ))}
      <div className="fact-row">Netto{exchange.sum >= 0 ? 'import' : 'eksport'}<b>{formatNumber(Math.abs(exchange.sum))} MW</b></div>
      {partial && <p className="attention">Nogle målinger mangler. Seneste brugbare tal vises.</p>}
      <p className="source">Energinet · Estimat kl. {timeLabel(updatedAt)}</p>
    </>
  )
}
