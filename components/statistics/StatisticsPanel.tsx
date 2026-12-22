'use client'

import { useId, useLayoutEffect, useRef, useState } from 'react'
import { ArrowDownWideNarrow, ArrowUpWideNarrow, ArrowUpRight, ChevronRight, Leaf, MapPin, Search, X } from 'lucide-react'
import type { StatControls, StatView } from '@/lib/hooks/useStatistics'
import { areaName, country, isEmissionsQuery, isEnvironment, periodLabel, statColor, statNumber, statisticResults } from '@/lib/statistics'
import { formatNumber, longDateLabel } from '@/lib/display'
import { placeName } from '@/lib/i18n/source'
import { useLocale, useText } from '@/components/LocaleProvider'
import { Linked } from '@/components/ui/linked'
import { ClimateCounter, StatCounter } from './StatCounter'
import { MetricPicker, StatCaption, StatKey } from './StatisticsControls'

function StatSearch({ view, select }: StatControls) {
  const locale = useLocale()
  const { statistics: t, metrics } = useText()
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
        <input aria-label={t.search} enterKeyHint="search" autoComplete="off" type="text"
          placeholder={t.search} value={query} onChange={event => setQuery(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Escape' && query) { event.preventDefault(); event.stopPropagation(); setQuery('') }
          }}/>
        {query && <button type="button" aria-label={t.clear} onClick={() => setQuery('')}><X size={16}/></button>}
      </form>
      {query.trim() && <div className="stat-search-results">
        {emissions && <button onClick={showClimate}>
          <Leaf size={16}/><span>{t.emissions}<small>{t.wholeCountry} · {t.environment}</small></span><ChevronRight size={16}/>
        </button>}
        {!emissions && !entries.length && <p role="status">{t.noResults}</p>}
        {entries.map(({ code, metric }, i) => <button key={code + metric} onClick={() => choose(i)}>
          <MapPin size={16}/><span>{code === country ? metrics[metric].label : areaName(code, locale)}
            <small>{code === country ? t.country : t.municipality(code) + ' · ' + metrics[metric].label}</small>
          </span><ChevronRight size={16}/>
        </button>)}
      </div>}
    </div>
  )
}

function Trend({ view, select }: StatControls) {
  const locale = useLocale()
  const t = useText().statistics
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
    return <div className="stat-surveys" role="group" aria-label={t.surveyYear}>
      {points.map((number, i) => <button key={data.periods[first + i]} aria-pressed={first + i === index} onClick={() => change(first + i)}>
        <b>{statNumber(metric, number, locale)}</b>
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
        <input type="range" min={first} max={latest} step={1} value={index} aria-label={t.periodOnMap}
          aria-valuetext={periodLabel(metric, period, false, locale) + ' · ' + statNumber(metric, value, locale)}
          onChange={event => change(event.currentTarget.valueAsNumber)}/>
      </div>
      <div className="trend-axis">
        <button onClick={() => change(first)}>{periodLabel(metric, data.periods[first], true, locale)}</button>
        <span>{t.drag}</span>
        <button onClick={() => change(latest)}>{index === latest ? periodLabel(metric, data.periods[latest], true, locale) : t.newest}</button>
      </div>
    </div>
  )
}

function YearChange({ view }: { view: StatView }) {
  const locale = useLocale()
  const { statistics: t, metrics } = useText()
  const { value, previous, definition } = view
  const { unit: own } = metrics[view.selection.metric]
  if (value == null || previous == null) return null
  const delta = value - previous
  const unit = own.trim() === '%' ? t.percentagePoints : own
  const interval = view.data?.table === 'AREALDK2' ? t.since(view.data.periods[view.index - 1]) : t.inOneYear
  return <span className="stat-change">{delta > 0 ? '+' : ''}{formatNumber(delta, definition.decimals, locale)}{unit}{interval}</span>
}

function Sources({ view }: { view: StatView }) {
  const locale = useLocale()
  const { statistics: t, metrics } = useText()
  const { definition: { table }, data } = view
  return (
    <details className="stat-sources">
      <summary>{t.agency} · {table} <span>{t.about}</span></summary>
      <p>{metrics[view.selection.metric].explanation}</p>
      {data && <p>{t.published(longDateLabel(data.updatedAt, locale))}{table === 'BEV22' && t.christianso}</p>}
      <p><a href={t.tableUrl + table} target="_blank" rel="noopener noreferrer">
        {t.openTable} <ArrowUpRight size={13}/>
      </a></p>
      <p><Linked text={t.boundaries} to={['https://datafordeler.dk/vejledning/brugervilkaar/kds-geografiske-data/', t.licenceUrl]}/></p>
    </details>
  )
}

function Ranking({ view, select }: StatControls) {
  const locale = useLocale()
  const t = useText().statistics
  const [ascending, setAscending] = useState(false)
  const { selection, rows } = view
  const { code, metric } = selection
  const ordered = ascending ? [...rows.filter(row => row.value != null).reverse(), ...rows.filter(row => row.value == null)] : rows
  const ranks = new Map(ordered.map((row, i) => [row.value, i + 1] as const).reverse())
  return (
    <section className="stat-ranking">
      <div>
        <h3>{t.municipalities} <span>{rows.length}</span></h3>
        <button onClick={() => setAscending(old => !old)} aria-label={ascending ? t.showHighest : t.showLowest}>
          {ascending ? t.lowestFirst : t.highestFirst} {ascending ? <ArrowUpWideNarrow size={16}/> : <ArrowDownWideNarrow size={16}/>}
        </button>
      </div>
      {ordered.map(row => {
        return <button key={row.code} aria-pressed={row.code === code} onClick={() => select({ ...selection, code: row.code }, true)}>
          <small>{row.value == null ? '–' : ranks.get(row.value)}</small>
          <i aria-hidden style={{ backgroundColor: statColor(metric, row.value) }}/>
          <span>{placeName(row.name, locale)}</span><b>{statNumber(metric, row.value, locale)}</b><ChevronRight size={14}/>
        </button>
      })}
    </section>
  )
}

export function StatisticsPanel({ view, select }: StatControls) {
  const locale = useLocale()
  const t = useText().statistics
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
      <div className="stat-topics" role="group" aria-label={t.topics}>
        <button aria-pressed={!climate} onClick={() => !climate || select({ code, metric: 'population' })}>{t.society}</button>
        <button aria-pressed={climate} onClick={() => climate || select({ code, metric: 'forest' })}><Leaf size={15}/>{t.environmentTab}</button>
      </div>
      <StatSearch view={view} select={select}/>
      {climate && <ClimateCounter/>}
      <MetricPicker view={view} select={select}/>
      <div className="stat-focus">
        <div className="stat-area">
          <h3>{areaName(code, locale)}</h3>
          {code !== country && <button onClick={() => select({ ...selection, code: country }, true)}>{t.country}</button>}
        </div>
        {series ? <>
          <strong>{statNumber(metric, value, locale)}</strong>
          <p className="stat-period"><StatCaption view={view}/></p>
          <YearChange view={view}/>
          {code !== country && <div className="stat-compare">
            <span>{t.denmark} <b>{statNumber(metric, series[country][index], locale)}</b></span>
            {rank ? <span>{t.rank(rank, available)}</span> : <span>{t.noFigure}</span>}
          </div>}
          <Trend view={view} select={select}/>
          <StatKey metric={metric}/>
          {available < rows.length && <p className="stat-missing">{t.greyAreas(rows.length - available)}</p>}
        </> : !error && <p role="status">{t.loadingTable}</p>}
        {error && <button className="wide-action" onClick={view.retry}>
          {series ? t.showingOld : t.unavailable}
        </button>}
      </div>
      <Sources view={view}/>
      {!climate && <StatCounter select={next => select(next)}/>}
      <Ranking view={view} select={select}/>
    </div>
  )
}
