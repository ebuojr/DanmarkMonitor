'use client'

import { ChartNoAxesColumn, ChevronDown, ChevronRight, ChevronUp, Leaf } from 'lucide-react'
import { useStatTable, type StatControls, type StatView } from '@/lib/hooks/useStatistics'
import { areaName, isEnvironment, metricIds, metrics, palette, periodLabel, statNumber } from '@/lib/statistics'
import { formatNumber } from '@/lib/display'
import type { Statistic } from '@/lib/types/statistics'

export function StatisticsSummary({ open }: { open: () => void }) {
  const { data } = useStatTable('FOLK1AM')
  const population = data?.series.population?.['000'].at(-1)
  const date = data?.periods.at(-1)
  return (
    <button className="summary-card stat-summary" onClick={open}>
      <span className="summary-head"><ChartNoAxesColumn size={17}/><b>Danmark i tal</b><span>98 kommuner</span><ChevronRight size={16}/></span>
      {population != null && date && <span className="stat-headline">
        <strong>{formatNumber(population)}</strong> indbyggere <small>{periodLabel('population', date)}</small>
      </span>}
    </button>
  )
}

export function MetricPicker({ view: { selection }, select }: StatControls) {
  const { code, metric } = selection
  return (
    <label className="stat-picker">
      {isEnvironment(metric) ? <Leaf size={17} className="stat-leaf"/> : <ChartNoAxesColumn size={18}/>}
      <span>{metrics[metric].label}</span><ChevronDown size={16}/>
      <select aria-label="Nøgletal på kortet" value={metric}
        onChange={event => select({ code, metric: event.target.value as Statistic })}>
        {[false, true].map(environment => <optgroup key={String(environment)} label={environment ? 'Klima og miljø' : 'Samfund'}>
          {metricIds.filter(id => isEnvironment(id) === environment).map(id => <option key={id} value={id}>{metrics[id].label}</option>)}
        </optgroup>)}
      </select>
    </label>
  )
}

export function StatKey({ metric }: { metric: Statistic }) {
  const { cuts, unit } = metrics[metric]
  const labels = cuts.map(v => Math.abs(v) >= 1000 ? (v / 1000).toLocaleString('da-DK') + 'k' : v.toLocaleString('da-DK'))
  return (
    <span className="stat-key" aria-label={'Farveskala i ' + (unit || 'antal')}>
      <span>{palette(metric).map((background, i) => <i key={background} style={{ background }}
        title={(i === 0 ? 'Under ' + formatNumber(cuts[0], metrics[metric].decimals)
          : i === cuts.length ? 'Fra ' + formatNumber(cuts[i - 1], metrics[metric].decimals)
          : 'Fra ' + formatNumber(cuts[i - 1], metrics[metric].decimals) + ' til under ' + formatNumber(cuts[i], metrics[metric].decimals)) + unit}/>)}</span>
      <span>{labels.map(label => <small key={label}>{label}</small>)}</span>
    </span>
  )
}

export function StatCaption({ view }: { view: StatView }) {
  const { period, selection: { metric }, error } = view
  return <>{period ? periodLabel(metric, period) : error ? 'Tallene mangler' : 'Henter tal…'}</>
}

// Colours show the published bands. Heights run continuously between the
// smallest and largest municipality, so the note names both ends.
export function ColumnNote({ view: { domain, selection: { metric } } }: { view: StatView }) {
  if (!domain) return null
  return <p className="column-note">Højde: {statNumber(metric, domain[0])} til {statNumber(metric, domain[1])}</p>
}

export function StatisticsPocket({ view, columns, open }: { view: StatView; columns: boolean; open: () => void }) {
  const { value, selection: { metric, code } } = view
  return (
    <div className="pocket stat-pocket glass">
      <button className="stat-pocket-open" onClick={open} aria-haspopup="dialog">
        <span className="sr-only">Åbn Danmark i tal · {metrics[metric].label} · </span>
        <span className="stat-pocket-title"><b>{areaName(code)}</b><strong>{statNumber(metric, value)}</strong><ChevronUp size={17}/></span>
        <span className="stat-pocket-note"><span><StatCaption view={view}/>{columns && <small>Højde viser værdien</small>}</span><StatKey metric={metric}/></span>
      </button>
    </div>
  )
}
