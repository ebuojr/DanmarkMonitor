'use client'

import { useEffect, useState } from 'react'
import { ChevronRight, Pause, Play } from 'lucide-react'
import { useStatTable } from '@/lib/hooks/useStatistics'
import { MOVEMENTS, type StatSelection } from '@/lib/types/statistics'
import { counterWindow, estimateCount } from '@/lib/statCounter'
import { formatNumber } from '@/lib/display'
import { country, periodLabel } from '@/lib/statistics'

const labels = { births: 'Fødte', deaths: 'Døde', moves: 'Flytninger' }

function useCounterClock(period: string | undefined, yearly: boolean) {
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
  const control = clock && <button type="button" aria-label={paused ? 'Start tællere' : 'Sæt tællere på pause'} onClick={() => setPaused(p => !p)}>
    <span>{clock.clock}</span>{paused ? <Play size={13}/> : <Pause size={13}/>}
  </button>
  return { now, clock, control }
}

export function StatCounter({ select }: { select: (next: StatSelection) => void }) {
  const { data, error, mutate } = useStatTable('BEV22')
  const [yearly, setYearly] = useState(false)
  const period = data?.periods.at(-1)
  const { now, clock, control } = useCounterClock(period, yearly)
  return (
    <section className="stat-counter" aria-label="Beregnet for hele Danmark">
      <div className="stat-counter-heading">
        <h3>Danmark <span>Skøn</span></h3>
        <div className="stat-switch">
          <button aria-pressed={!yearly} onClick={() => setYearly(false)}>I dag</button>
          <button aria-pressed={yearly} onClick={() => setYearly(true)}>I år</button>
        </div>
      </div>
      {!data ? error
        ? <button className="wide-action" onClick={() => void mutate()}>Hent tællere igen</button>
        : <p role="status">Henter fødsler, dødsfald og flytninger…</p>
        : !clock ? <p>{now ? 'Referenceperioden er for gammel til et skøn.' : 'Beregner…'}</p>
        : <>
          <div className="counter-cells" aria-live="off">
            {MOVEMENTS.map(metric => {
              const estimate = estimateCount(data.series[metric]?.[country].at(-1), clock)
              return <button key={metric} onClick={() => select({ metric, code: country })}
                title={'Vis ' + labels[metric].toLowerCase() + ' på kortet'}>
                <span>{labels[metric]} <ChevronRight size={12}/></span>
                <strong>{formatNumber(estimate?.count)}</strong>
                <span className="counter-progress" aria-hidden><i style={{ transform: 'scaleX(' + (estimate?.progress ?? 0) + ')' }}/></span>
              </button>
            })}
          </div>
          <div className="counter-meta">
            <details>
              <summary>Sådan beregnes skønnet</summary>
              <p>Vi fordeler antallet fra {periodLabel('births', period!)} jævnt over tid og tæller fra
                {yearly ? ' 1. januar' : ' midnat'} dansk tid. Linjen viser fremdriften mod næste beregnede hændelse.</p>
              <p>Det er et skøn for hele Danmark, ikke løbende registreringer. Flytninger er mellem kommuner.
                Kommunekortet viser de opgjorte tal for fire kvartaler.</p>
              <a href="https://www.statistikbanken.dk/BEV22" target="_blank" rel="noopener noreferrer">Danmarks Statistik · BEV22</a>
            </details>
            {control}
          </div>
          {error && <p>Viser senest hentede tal. Kunne ikke opdatere.</p>}
        </>}
    </section>
  )
}

// TEMA9007 is a national series. Keep it independent of the selected
// municipality and its date. The daily rate always uses the latest full year.
export function ClimateCounter() {
  const { data, error, mutate } = useStatTable('TEMA9007')
  const [picked, setPicked] = useState<string>()
  const year = data?.periods.at(-1)
  const { clock, control } = useCounterClock(year, false)
  const series = data?.series.emissions?.[country]
  if (!data || !year || !series) return error
    ? <button className="wide-action" onClick={() => void mutate()}>Hent klimatal igen</button>
    : <p className="climate-loading" role="status">Henter Danmarks drivhusgasser…</p>
  const index = picked && data.periods.includes(picked) ? data.periods.indexOf(picked) : series.length - 1
  const amount = series[index]
  const max = Math.max(1, ...series.map(value => value ?? 0))
  const baseline = series[data.periods.indexOf('1990')]
  const delta = baseline && amount != null ? (amount - baseline) * 100 / baseline : null
  const latest = series.at(-1)
  const estimate = estimateCount(latest != null ? latest * 1_000_000 : null, clock)
  return (
    <section className="stat-counter climate-counter" aria-label="Udledning af drivhusgasser i Danmark">
      <div className="climate-heading"><h3>Drivhusgasser</h3><span>Hele Danmark</span></div>
      <div className="climate-total">
        <b>{formatNumber(amount)} mio. ton CO₂e</b> <span>i {data.periods[index]}</span>
      </div>
      <div className="climate-chart">
        <div aria-hidden>{series.map((v, i) => <i key={data.periods[i]} data-current={i === index}
          style={{ height: (v ?? 0) * 100 / max + '%' }}/>)}</div>
        <input type="range" min={0} max={series.length - 1} value={index} aria-label="År for Danmarks drivhusgasudledning"
          aria-valuetext={data.periods[index] + ' · ' + formatNumber(amount) + ' mio. ton CO₂e'}
          onChange={event => setPicked(data.periods[event.target.valueAsNumber])}/>
      </div>
      <div className="trend-axis">
        <button onClick={() => setPicked(data.periods[0])}>{data.periods[0]}</button>
        <span>{delta != null && index > 0 ? (delta > 0 ? '+' : '') + formatNumber(delta) + ' % siden 1990' : 'Træk for at skifte'}</span>
        <button onClick={() => setPicked(undefined)}>{year}</button>
      </div>
      <div className="climate-today" aria-live="off"><span>Skøn i dag</span>
        <b>{estimate ? formatNumber(estimate.count) + ' ton CO₂e' : '–'}</b>
      </div>
      <div className="counter-meta">
        <details>
          <summary>Om udledningen og skønnet</summary>
          <p>Udledning i Danmark i CO₂-ækvivalenter. Tallene er afrundet til hele millioner ton. CO₂ fra
            afbrænding af biomasse samt udledning og optag fra arealanvendelse og skovbrug (LULUCF) er udeladt.</p>
          <p>Skønnet fordeler {formatNumber(latest)} mio. ton fra {year} jævnt over årets sekunder og tæller fra
            midnat dansk tid. Det er ikke en måling. Valg af år ændrer kun søjlediagrammet.</p>
          <a href="https://www.statistikbanken.dk/TEMA9007" target="_blank" rel="noopener noreferrer">Danmarks Statistik · TEMA9007</a>
        </details>
        {control}
      </div>
      {error && <p>Viser senest hentede tal. Kunne ikke opdatere.</p>}
    </section>
  )
}
