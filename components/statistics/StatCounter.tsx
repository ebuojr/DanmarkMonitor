'use client'

import { useEffect, useState } from 'react'
import { ChevronRight, Pause, Play } from 'lucide-react'
import { useStatTable } from '@/lib/hooks/useStatistics'
import { MOVEMENTS, type StatSelection } from '@/lib/types/statistics'
import { counterWindow, estimateCount } from '@/lib/statCounter'
import { formatNumber } from '@/lib/display'
import { country, periodLabel } from '@/lib/statistics'
import { useLocale, useText } from '@/components/LocaleProvider'

function useCounterClock(period: string | undefined, yearly: boolean) {
  const t = useText().counter
  const [now, setNow] = useState<number>()
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    if (paused || !period) return
    const tick = () => { if (!document.hidden) setNow(Date.now()) }
    queueMicrotask(tick)
    const timer = window.setInterval(tick, 1000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [paused, period])
  const clock = now && period ? counterWindow(period, now, yearly) : null
  const control = clock && <button type="button" aria-label={paused ? t.start : t.pause} onClick={() => setPaused(p => !p)}>
    <span>{clock.clock}</span>{paused ? <Play size={13}/> : <Pause size={13}/>}
  </button>
  return { now, clock, control }
}

export function StatCounter({ select }: { select: (next: StatSelection) => void }) {
  const locale = useLocale()
  const { counter: t, statistics } = useText()
  const { data, error, mutate } = useStatTable('BEV22')
  const [yearly, setYearly] = useState(false)
  const period = data?.periods.at(-1)
  const { now, clock, control } = useCounterClock(period, yearly)
  return (
    <section className="stat-counter" aria-label={t.region}>
      <div className="stat-counter-heading">
        <h3>{t.denmark} <span>{t.estimate}</span></h3>
        <div className="stat-switch">
          <button aria-pressed={!yearly} onClick={() => setYearly(false)}>{t.today}</button>
          <button aria-pressed={yearly} onClick={() => setYearly(true)}>{t.thisYear}</button>
        </div>
      </div>
      {!data ? error
        ? <button className="wide-action" onClick={() => void mutate()}>{t.retry}</button>
        : <p role="status">{t.loading}</p>
        : !clock ? <p>{now ? t.tooOld : t.calculating}</p>
        : <>
          <div className="counter-cells" aria-live="off">
            {MOVEMENTS.map(metric => {
              const estimate = estimateCount(data.series[metric]?.[country].at(-1), clock)
              return <button key={metric} onClick={() => select({ metric, code: country })}
                title={t.show(t[metric])}>
                <span>{t[metric]} <ChevronRight size={12}/></span>
                <strong>{formatNumber(estimate?.count, 0, locale)}</strong>
                <span className="counter-progress" aria-hidden><i style={{ transform: 'scaleX(' + (estimate?.progress ?? 0) + ')' }}/></span>
              </button>
            })}
          </div>
          <div className="counter-meta">
            <details>
              <summary>{t.method}</summary>
              <p>{t.methodText(periodLabel('births', period!, false, locale), yearly)}</p>
              <p>{t.methodNote}</p>
              <a href={statistics.tableUrl + 'BEV22'} target="_blank" rel="noopener noreferrer">{statistics.agency} · BEV22</a>
            </details>
            {control}
          </div>
          {error && <p>{t.outdated}</p>}
        </>}
    </section>
  )
}

// TEMA9007 is a national series. Keep it independent of the selected
// municipality and its date. The daily rate always uses the latest full year.
export function ClimateCounter() {
  const locale = useLocale()
  const { climate: c, counter: t, statistics } = useText()
  const { data, error, mutate } = useStatTable('TEMA9007')
  const [picked, setPicked] = useState<string>()
  const year = data?.periods.at(-1)
  const { clock, control } = useCounterClock(year, false)
  const series = data?.series.emissions?.[country]
  if (!data || !year || !series) return error
    ? <button className="wide-action" onClick={() => void mutate()}>{c.retry}</button>
    : <p className="climate-loading" role="status">{c.loading}</p>
  const index = picked && data.periods.includes(picked) ? data.periods.indexOf(picked) : series.length - 1
  const amount = series[index]
  const max = Math.max(1, ...series.map(value => value ?? 0))
  const baseline = series[data.periods.indexOf('1990')]
  const delta = baseline && amount != null ? (amount - baseline) * 100 / baseline : null
  const latest = series.at(-1)
  const estimate = estimateCount(latest != null ? latest * 1_000_000 : null, clock)
  return (
    <section className="stat-counter climate-counter" aria-label={c.region}>
      <div className="climate-heading"><h3>{c.title}</h3><span>{c.denmark}</span></div>
      <div className="climate-total">
        <b>{c.amount(formatNumber(amount, 0, locale))}</b> <span>{c.inYear(data.periods[index])}</span>
      </div>
      <div className="climate-chart">
        <div aria-hidden>{series.map((v, i) => <i key={data.periods[i]} data-current={i === index}
          style={{ height: (v ?? 0) * 100 / max + '%' }}/>)}</div>
        <input type="range" min={0} max={series.length - 1} value={index} aria-label={c.slider}
          aria-valuetext={data.periods[index] + ' · ' + c.amountLong(formatNumber(amount, 0, locale))}
          onChange={event => setPicked(data.periods[event.target.valueAsNumber])}/>
      </div>
      <div className="trend-axis">
        <button onClick={() => setPicked(data.periods[0])}>{data.periods[0]}</button>
        <span>{delta != null && index > 0 ? c.since1990((delta > 0 ? '+' : '') + formatNumber(delta, 0, locale)) : c.drag}</span>
        <button onClick={() => setPicked(undefined)}>{year}</button>
      </div>
      <div className="climate-today" aria-live="off"><span>{c.today}</span>
        <b>{estimate ? c.tonnes(formatNumber(estimate.count, 0, locale)) : '–'}</b>
      </div>
      <div className="counter-meta">
        <details>
          <summary>{c.about}</summary>
          <p>{c.aboutText}</p>
          <p>{c.aboutEstimate(formatNumber(latest, 0, locale), year)}</p>
          <a href={statistics.tableUrl + 'TEMA9007'} target="_blank" rel="noopener noreferrer">{statistics.agency} · TEMA9007</a>
        </details>
        {control}
      </div>
      {error && <p>{t.outdated}</p>}
    </section>
  )
}
