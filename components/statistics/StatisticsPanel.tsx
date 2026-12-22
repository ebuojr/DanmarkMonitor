'use client'

import { useId, useLayoutEffect, useRef, useState } from 'react'
import { ArrowDownWideNarrow, ArrowUpWideNarrow, ArrowUpRight, ChevronRight, Leaf, MapPin, Search, X } from 'lucide-react'
import type { StatControls, StatView } from '@/lib/hooks/useStatistics'
import { areaName, country, isEmissionsQuery, isEnvironment, metrics, periodLabel, statColor, statNumber, statisticResults } from '@/lib/statistics'
import { formatNumber } from '@/lib/display'
import { ClimateCounter, StatCounter } from './StatCounter'
import { MetricPicker, StatCaption, StatKey } from './StatisticsControls'

function StatSearch({ view, select }: StatControls) {
  const [query, setQuery] = useState('')
  const entries = statisticResults(query, view.selection.metric)
  const emissions = isEmissionsQuery(query)
  const showClimate = () => {
    setQuery('')
    select({ metric: 'forest', code: country })
  }
  const choose = (index: number) => {
    const next = entries[index]
    if (!next) return
    setQuery('')
    select({ ...next, period: next.metric === view.selection.metric ? view.selection.period : undefined }, true)
  }
  return (
    <div className="stat-search">
      <form role="search" onSubmit={event => { event.preventDefault(); if (emissions) showClimate(); else choose(0) }}>
        <Search size={16}/>
        <input aria-label="Søg kommune eller nøgletal" enterKeyHint="search" autoComplete="off" type="text"
          placeholder="Søg kommune eller nøgletal" value={query} onChange={event => setQuery(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Escape' && query) { event.preventDefault(); event.stopPropagation(); setQuery('') }
          }}/>
        {query && <button type="button" aria-label="Ryd søgning" onClick={() => setQuery('')}><X size={16}/></button>}
      </form>
      {query.trim() && <div className="stat-search-results">
        {emissions && <button onClick={showClimate}>
          <Leaf size={16}/><span>Udledning af drivhusgasser<small>Hele Danmark · Klima og miljø</small></span><ChevronRight size={16}/>
        </button>}
        {!emissions && !entries.length && <p role="status">Ingen resultater. Prøv fx “Billund” eller “ledighed”.</p>}
        {entries.map(({ code, metric }, i) => <button key={code + metric} onClick={() => choose(i)}>
          <MapPin size={16}/><span>{code === country ? metrics[metric].label : areaName(code)}
            <small>{code === country ? 'Hele landet' : 'Kommune ' + code + ' · ' + metrics[metric].label}</small>
          </span><ChevronRight size={16}/>
        </button>)}
      </div>}
    </div>
  )
}

function Trend({ view, select }: StatControls) {
  const { data, series, selection, first, latest, index, period, value } = view
  const { metric, code } = selection
  const id = useId()
  if (!data || !series || !period || first >= latest) return null
  const points = series[code].slice(first)
  const numbers = points.filter(v => v != null)
  const min = numbers.length ? Math.min(...numbers) : 0
  const height = numbers.length ? Math.max(...numbers) - min : 0
  const x = (i: number) => i * 300 / (points.length - 1)
  const y = (v: number) => height ? 64 - (v - min) / height * 54 : 37
  const path = points.map((v, i) => v == null ? '' :
    (points[i - 1] == null ? 'M' : 'L') + x(i) + ' ' + y(v)).join(' ')
  const change = (i: number) => select({ ...selection, period: i === latest ? undefined : data.periods[i] })
  // These are four separate surveys, not an annual time series.
  if (data.table === 'AREALDK2') {
    const max = Math.max(1, ...numbers)
    return <div className="stat-surveys" role="group" aria-label="Opgørelsesår på kortet">
      {points.map((number, i) => <button key={data.periods[first + i]} aria-pressed={first + i === index} onClick={() => change(first + i)}>
        <b>{statNumber(metric, number)}</b>
        <i style={{ height: (number ?? 0) * 32 / max + 'px' }} aria-hidden/>
        <span>{data.periods[first + i]}</span>
      </button>)}
    </div>
  }
  return (
    <div className="stat-trend" data-empty={!numbers.length}>
      <div>
        <svg viewBox="0 0 300 74" preserveAspectRatio="none" aria-hidden>
          <defs><linearGradient id={id} x2="0" y2="1">
            <stop stopColor="currentColor" stopOpacity=".23"/><stop offset="1" stopColor="currentColor" stopOpacity="0"/>
          </linearGradient></defs>
          {(numbers.length ? [10, 37, 64] : [37]).map(row => <path key={row} d={'M0 ' + row + 'H300'} stroke="var(--divider)"/>)}
          {numbers.length === points.length && <path d={path + 'L300 74H0Z'} fill={'url(#' + id + ')'}/>}
          {numbers.length > 0 && <path d={path} fill="none" stroke="currentColor" vectorEffect="non-scaling-stroke" strokeWidth="2.1" strokeLinejoin="round"/>}
          <path d={'M' + x(index - first) + ' 2v70'} stroke="currentColor" strokeDasharray="2 2"/>
          <circle cx={x(index - first)} cy={value == null ? 37 : y(value)} fill={value == null ? 'var(--surface)' : 'currentColor'} stroke={value == null ? 'currentColor' : 'var(--surface)'} strokeWidth="2" r="5"/>
        </svg>
        <input type="range" min={first} max={latest} step={1} value={index} aria-label="Periode på kortet"
          aria-valuetext={periodLabel(metric, period) + ' · ' + statNumber(metric, value)}
          onChange={event => change(event.currentTarget.valueAsNumber)}/>
      </div>
      <div className="trend-axis">
        <button onClick={() => change(first)}>{periodLabel(metric, data.periods[first], true)}</button>
        <span>Træk for at skifte</span>
        <button onClick={() => change(latest)}>{index === latest ? periodLabel(metric, data.periods[latest], true) : 'Nyeste tal'}</button>
      </div>
    </div>
  )
}

function YearChange({ view }: { view: StatView }) {
  const { value, previous, definition } = view
  if (value == null || previous == null) return null
  const delta = value - previous
  const unit = definition.unit === ' %' ? ' procentpoint' : definition.unit
  const interval = view.data?.table === 'AREALDK2' ? ' siden ' + view.data.periods[view.index - 1] : ' på ét år'
  return <span className="stat-change">{delta > 0 ? '+' : ''}{formatNumber(delta, definition.decimals)}{unit}{interval}</span>
}

function Sources({ view }: { view: StatView }) {
  const { definition: { table, explanation }, data } = view
  return (
    <details className="stat-sources">
      <summary>Danmarks Statistik · {table} <span>Om tallene</span></summary>
      <p>{explanation}</p>
      {data && <p>Udgivet {new Date(data.updatedAt).toLocaleDateString('da-DK', {
        timeZone: 'Europe/Copenhagen', dateStyle: 'long',
      })}. {table === 'BEV22' && 'Landstallet omfatter også Christiansø.'}</p>}
      <p><a href={'https://www.statistikbanken.dk/' + table} target="_blank" rel="noopener noreferrer">
        Åbn tabellen i Statistikbanken <ArrowUpRight size={13}/>
      </a></p>
      <p>Forenklede kommunegrænser fra <a href="https://datafordeler.dk/vejledning/brugervilkaar/kds-geografiske-data/"
        target="_blank" rel="noopener noreferrer">Klimadatastyrelsen, DAGI</a>. Data og kort er bearbejdet under
        {' '}<a href="https://creativecommons.org/licenses/by/4.0/deed.da" rel="noopener noreferrer" target="_blank">CC BY 4.0</a>.</p>
    </details>
  )
}

function Ranking({ view, select }: StatControls) {
  const [ascending, setAscending] = useState(false)
  const { selection, rows } = view
  const { code, metric } = selection
  const ordered = ascending ? [...rows.filter(row => row.value != null).reverse(), ...rows.filter(row => row.value == null)] : rows
  const ranks = new Map(ordered.map((row, i) => [row.value, i + 1] as const).reverse())
  return (
    <section className="stat-ranking">
      <div>
        <h3>Kommuner <span>{rows.length}</span></h3>
        <button onClick={() => setAscending(old => !old)} aria-label={ascending ? 'Vis højeste først' : 'Vis laveste først'}>
          {ascending ? 'Laveste først' : 'Højeste først'} {ascending ? <ArrowUpWideNarrow size={16}/> : <ArrowDownWideNarrow size={16}/>}
        </button>
      </div>
      {ordered.map(row => {
        return <button key={row.code} aria-pressed={row.code === code} onClick={() => select({ ...selection, code: row.code }, true)}>
          <small>{row.value == null ? '–' : ranks.get(row.value)}</small>
          <i aria-hidden style={{ backgroundColor: statColor(metric, row.value) }}/>
          <span>{row.name}</span><b>{statNumber(metric, row.value)}</b><ChevronRight size={14}/>
        </button>
      })}
    </section>
  )
}

export function StatisticsPanel({ view, select }: StatControls) {
  const { selection, value, series, error, index, rows } = view
  const { metric, code } = selection
  const top = useRef<HTMLDivElement>(null)
  const climate = isEnvironment(metric)
  useLayoutEffect(() => {
    if (top.current?.parentElement) top.current.parentElement.scrollTop = 0
  }, [code, metric, view.focusRequest])
  const available = rows.filter(row => row.value != null).length
  const rank = value == null ? null : rows.findIndex(row => row.value === value) + 1
  return (
    <div ref={top} className="stat-panel" data-climate={climate}>
      <div className="stat-topics" role="group" aria-label="Statistikemne">
        <button aria-pressed={!climate} onClick={() => !climate || select({ code, metric: 'population' })}>Samfund</button>
        <button aria-pressed={climate} onClick={() => climate || select({ code, metric: 'forest' })}><Leaf size={15}/>Klima og miljø</button>
      </div>
      <StatSearch view={view} select={select}/>
      {climate && <ClimateCounter/>}
      <MetricPicker view={view} select={select}/>
      <div className="stat-focus">
        <div className="stat-area">
          <h3>{areaName(code)}</h3>
          {code !== country && <button onClick={() => select({ ...selection, code: country }, true)}>Hele landet</button>}
        </div>
        {series ? <>
          <strong>{statNumber(metric, value)}</strong>
          <p className="stat-period"><StatCaption view={view}/></p>
          <YearChange view={view}/>
          {code !== country && <div className="stat-compare">
            <span>Danmark <b>{statNumber(metric, series[country][index])}</b></span>
            {rank ? <span>Nr. {rank} af {available}</span> : <span>Tal mangler</span>}
          </div>}
          <Trend view={view} select={select}/>
          <StatKey metric={metric}/>
          {available < rows.length && <p className="stat-missing">Grå felter · Tal mangler for {rows.length - available} kommuner</p>}
        </> : !error && <p role="status">Henter tal fra Statistikbanken…</p>}
        {error && <button className="wide-action" onClick={view.retry}>
          {series ? 'Viser tidligere tal. Opdater igen' : 'Tal utilgængelige. Prøv igen'}
        </button>}
      </div>
      <Sources view={view}/>
      {!climate && <StatCounter select={next => select(next)}/>}
      <Ranking view={view} select={select}/>
    </div>
  )
}
