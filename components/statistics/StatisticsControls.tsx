'use client'

import { ChartNoAxesColumn, ChevronDown, ChevronRight, ChevronUp, Leaf } from 'lucide-react'
import { useStatTable, type StatControls, type StatView } from '@/lib/hooks/useStatistics'
import { areaName, isEnvironment, metricIds, metrics, palette, periodLabel, statNumber } from '@/lib/statistics'
import { formatNumber } from '@/lib/display'
import type { Statistic } from '@/lib/types/statistics'
import { useLocale, useText } from '@/components/LocaleProvider'

export function StatisticsSummary({ open }: { open: () => void }) {
  const locale = useLocale()
  const t = useText().statistics
  const { data } = useStatTable('FOLK1AM')
  const population = data?.series.population?.['000'].at(-1)
  const date = data?.periods.at(-1)
  return (
    <button className="summary-card stat-summary" onClick={open}>
      <span className="summary-head"><ChartNoAxesColumn size={17}/><b>{t.title}</b><span>{t.municipalityCount}</span><ChevronRight size={16}/></span>
      {population != null && date && <span className="stat-headline">
        <strong>{formatNumber(population, 0, locale)}</strong> {t.inhabitants} <small>{periodLabel('population', date, false, locale)}</small>
      </span>}
    </button>
  )
}

export function MetricPicker({ view: { selection }, select }: StatControls) {
  const { statistics: t, metrics } = useText()
  const { code, metric } = selection
  return (
    <label className="stat-picker">
      {isEnvironment(metric) ? <Leaf size={17} className="stat-leaf"/> : <ChartNoAxesColumn size={18}/>}
      <span>{metrics[metric].label}</span><ChevronDown size={16}/>
      <select aria-label={t.metricOnMap} value={metric}
        onChange={event => select({ code, metric: event.target.value as Statistic })}>
        {[false, true].map(environment => <optgroup key={String(environment)} label={environment ? t.environment : t.society}>
          {metricIds.filter(id => isEnvironment(id) === environment).map(id => <option key={id} value={id}>{metrics[id].label}</option>)}
        </optgroup>)}
      </select>
    </label>
  )
}

export function StatKey({ metric }: { metric: Statistic }) {
  const locale = useLocale()
  const { statistics: t, metrics: texts } = useText()
  const { cuts, decimals } = metrics[metric]
  const { unit } = texts[metric]
  const bound = (i: number) => formatNumber(cuts[i], decimals, locale)
  const short = (value: number) => formatNumber(value, Number.isInteger(value) ? 0 : String(value).split('.')[1].length, locale)
  const labels = cuts.map(v => Math.abs(v) >= 1000 ? short(v / 1000) + 'k' : short(v))
  return (
    <span className="stat-key" aria-label={t.scale(unit)}>
      <span>{palette(metric).map((background, i) => <i key={background} style={{ background }}
        title={(i === 0 ? t.under(bound(0)) : i === cuts.length ? t.above(bound(i - 1)) : t.between(bound(i - 1), bound(i))) + unit}/>)}</span>
      <span>{labels.map(label => <small key={label}>{label}</small>)}</span>
    </span>
  )
}

export function StatCaption({ view }: { view: StatView }) {
  const locale = useLocale()
  const t = useText().statistics
  const { period, selection: { metric }, error } = view
  return <>{period ? periodLabel(metric, period, false, locale) : error ? t.missing : t.loading}</>
}

// Colours show the published bands. Heights run continuously between the
// smallest and largest municipality, so the note names both ends.
export function ColumnNote({ view: { domain, selection: { metric } } }: { view: StatView }) {
  const locale = useLocale()
  const t = useText().statistics
  if (!domain) return null
  return <p className="column-note">{t.heights(statNumber(metric, domain[0], locale), statNumber(metric, domain[1], locale))}</p>
}

export function StatisticsPocket({ view, columns, open }: { view: StatView; columns: boolean; open: () => void }) {
  const locale = useLocale()
  const { statistics: t, metrics } = useText()
  const { value, selection: { metric, code } } = view
  return (
    <div className="pocket stat-pocket glass">
      <button className="stat-pocket-open" onClick={open} aria-haspopup="dialog">
        <span className="sr-only">{t.open(metrics[metric].label)}</span>
        <span className="stat-pocket-title"><b>{areaName(code, locale)}</b><strong>{statNumber(metric, value, locale)}</strong><ChevronUp size={17}/></span>
        <span className="stat-pocket-note"><span><StatCaption view={view}/>{columns && <small>{t.heightNote}</small>}</span><StatKey metric={metric}/></span>
      </button>
    </div>
  )
}
