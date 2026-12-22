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
import { siteName } from '@/lib/i18n/source'
import { useLocale, useText } from '@/components/LocaleProvider'

interface Props {
  initialZone: 'dk1' | 'dk2'
  onFocus: (target: FocusTarget) => void
  activeTarget?: FocusTarget | null
}

type View = 'price' | 'production' | 'turbine' | 'solar'
const siteQueries = new WeakMap<FocusTarget, string>()

export function EnergyWidget({ onFocus, activeTarget, initialZone }: Props) {
  const locale = useLocale()
  const t = useText().energy
  const [view, setView] = useState<View>(
    activeTarget?.kind === 'turbine' || activeTarget?.kind === 'solar' ? activeTarget.kind : 'price')
  const [query, setQuery] = useState(() => (activeTarget && siteQueries.get(activeTarget)) || '')
  const wind = view === 'turbine'
  const sites = view === 'price' || view === 'production' ? [] :
    energySites(view, wind ? WIND_TURBINES_GEOJSON.features : SOLAR_PARKS_GEOJSON.features, query, name => siteName(name, 'en'))
  const searchLabel = wind ? t.searchWind : t.searchSolar

  function show(next: View) {
    if (next !== view) setQuery('')
    setView(next)
  }

  return (
    <div className="detail-block">
      <div className="segments energy-segments" role="group" aria-label={t.views}>
        <button type="button" aria-pressed={view === 'price'} onClick={() => show('price')}>{t.prices}</button>
        <button type="button" aria-pressed={view === 'production'} onClick={() => show('production')}>{t.production}</button>
        <button type="button" aria-pressed={wind} onClick={() => show('turbine')}>{t.windFarms}</button>
        <button type="button" aria-pressed={view === 'solar'} onClick={() => show('solar')}>{t.solarParks}</button>
      </div>
      {view === 'price' ? <PriceWidget key={initialZone} initialZone={initialZone} /> : view === 'production' ? <Production /> : <>
        <input type="search" className="road-select" placeholder={searchLabel} aria-label={searchLabel}
          value={query} onChange={event => setQuery(event.target.value)} />
        <p className="source">{wind ? t.windSource : t.solarSource}</p>
        {!sites.length && <p className="subtle" role="status">{t.noSites}</p>}
        {sites.map(target => {
          const { name, capacity_mw, year } = target.props
          const turbines = target.kind === 'turbine' ? target.props.turbines : 0
          const details = [wind ? t.windFarm : t.solarPark, turbines > 0 && t.turbines(turbines), year]
          return (
            <button type="button" key={name} className="map-list-row"
              aria-current={activeTarget?.kind === target.kind && activeTarget.props.name === name || undefined}
              onClick={() => {
                siteQueries.set(target, query)
                onFocus(target)
              }}>
              {wind ? <Wind size={17} /> : <Sun size={17} />}
              <span>{siteName(name, locale)}<small>{details.filter(Boolean).join(' · ')}</small></span>
              <b>{formatNumber(capacity_mw, Number.isInteger(capacity_mw) ? 0 : 1, locale)} MW</b>
              <ChevronRight size={16} />
            </button>
          )
        })}
      </>}
    </div>
  )
}

function Production() {
  const locale = useLocale()
  const { energy: t, countries } = useText()
  const { data: response, error, isLoading } = useEnergy()
  if (isLoading) return <WidgetSkeleton lines={5} />
  if (error || !response?.data) return <WidgetError label={t.unavailable} />
  const { production, exchange, co2, windOffshore, windOnshore, updatedAt, partial } = response.data
  const sources = [
    { label: t.offshore, value: windOffshore, color: '#138dac' },
    { label: t.onshore, value: windOnshore, color: '#1bb69a' },
    { label: t.solar, value: production.solar, color: '#ffb631' },
    { label: t.smallPlants, value: production.smallPlants, color: '#8497b5' },
    { label: t.largePlants, value: production.largePlants, color: '#586e94' },
  ]
  return (
    <>
      <h3>{t.danishProduction}</h3>
      <div className="large-reading">{formatNumber(production.total, 0, locale)} <small>MW</small></div>
      <div className="power-bar" aria-hidden>
        {sources.map(s => s.value != null && s.value > 0 && <span key={s.label} style={{ flex: s.value, backgroundColor: s.color }} />)}
      </div>
      {sources.map(s => <div key={s.label} className="fact-row">
        <i style={{ backgroundColor: s.color }}/>{s.label}<b>{formatNumber(s.value, 0, locale)} MW</b>
      </div>)}
      <div className="fact-row">{t.co2}<b>{formatNumber(co2, 0, locale)} g/kWh</b></div>
      <h3>{t.exchange}</h3>
      {exchange.flows.map(flow => (
        <div className="fact-row" key={flow.label}>{(countries as Record<string, string>)[flow.label] ?? flow.label}
          <b>{t.flow(flow.mw >= 0)} · {formatNumber(Math.abs(flow.mw), 0, locale)} MW</b>
        </div>
      ))}
      <div className="fact-row">{t.net(exchange.sum >= 0)}<b>{formatNumber(Math.abs(exchange.sum), 0, locale)} MW</b></div>
      {partial && <p className="attention">{t.partial}</p>}
      <p className="source">{t.source(timeLabel(updatedAt))}</p>
    </>
  )
}
