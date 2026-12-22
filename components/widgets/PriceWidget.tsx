'use client'

import { useId, useState } from 'react'
import { usePrices } from '@/lib/hooks/usePrices'
import { formatNumber, timeLabel } from '@/lib/display'
import type { PriceData } from '@/lib/types/prices'
import { WidgetError, WidgetSkeleton } from '@/components/ui/widget-state'

type Zone = 'dk1' | 'dk2'

function plot(data: PriceData, zone: Zone) {
  const values = (data.series ?? []).map(p => p[zone])
  const available = values.filter(v => v != null)
  const min = Math.min(...available)
  const max = Math.max(...available)
  const x = (n: number) => (n / Math.max(1, values.length - 1)) * 300
  const y = (v: number) => max === min ? 48 : 88 - 80 * (v - min) / (max - min)
  let line = '', fill = ''
  for (let i = 0; i < values.length; i++) {
    const v = values[i]
    if (v == null) continue
    const point = x(i) + ' ' + y(v)
    line += (values[i - 1] == null ? 'M' : 'L') + point
    if (values[i - 1] == null) fill += 'M' + x(i) + ' 96'
    fill += 'L' + point
    if (values[i + 1] == null) fill += 'L' + x(i) + ' 96Z'
  }
  return { min, max, x, y, line, fill, values }
}

export function PriceGraph({ data, zone, index }: { data: PriceData; zone: Zone; index?: number }) {
  const id = useId()
  const { line, fill, x, y, values } = plot(data, zone)
  if (!line) return null
  const cursor = index ?? data.series?.findIndex(point => point.startUTC === data.current?.startUTC) ?? -1
  const amount = values[cursor]
  return (
    <svg className="price-graph" viewBox="0 0 300 96" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".23"/><stop offset="1" stopColor="currentColor" stopOpacity="0"/>
        </linearGradient>
      </defs>
      <path d={fill} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.85" vectorEffect="non-scaling-stroke" />
      {amount != null && <g>
        {index != null && <path d={`M${x(cursor)} 0V96`} stroke="currentColor" strokeDasharray="3 3" opacity=".65" />}
        <circle cx={x(cursor)} cy={y(amount)} r={index != null ? 4 : 9} fill="currentColor" stroke="var(--card)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      </g>}
    </svg>
  )
}

export function PriceWidget({ initialZone }: { initialZone: Zone }) {
  const { data: response, error, isLoading } = usePrices()
  const [zone, setZone] = useState<Zone>(initialZone)
  const [chosen, setChosen] = useState<string | null>(null)
  const data = response?.data

  if (isLoading) return <WidgetSkeleton lines={4} />
  if (error || !data?.series?.length) return <WidgetError label="Elpriser er ikke tilgængelige lige nu" />

  const { min, max } = plot(data, zone)
  const currentIndex = data.series.findIndex(p => p.startUTC === data.current?.startUTC)
  const selectedIndex = chosen ? data.series.findIndex(p => p.startUTC === chosen) : -1
  const index = selectedIndex < 0 ? currentIndex : selectedIndex
  const point = data.series[index]
  const time = point?.hourDK.slice(11, 16)
  const duplicate = point && data.series.some((p, i) => i !== index && p.hourDK === point.hourDK)
  return (
    <div className="detail-block">
      <div className="segments" role="group" aria-label="Prisområde">
        <button aria-pressed={zone === 'dk1'} onClick={() => setZone('dk1')}>DK1 · Vest</button>
        <button aria-pressed={zone === 'dk2'} onClick={() => setZone('dk2')}>DK2 · Øst</button>
      </div>
      <div className="price-detail-head">
        <span><strong>{formatNumber(point?.[zone], 2)}</strong> øre/kWh</span>
        {time && <span>{index === currentIndex ? 'Nu · ' : ''}{time}
          {duplicate && point.startUTC && <small> ({point.startUTC.slice(11, 16)} UTC)</small>}</span>}
      </div>
      {!point && <p className="subtle">Prisen mangler for dette kvarter.</p>}
      <div className="interactive-chart">
        <PriceGraph data={data} zone={zone} index={index} />
        <input type="range" min={0} max={data.series.length - 1} value={Math.max(index, 0)}
          aria-label="Tidspunkt for spotpris"
          aria-valuetext={point ? `${time}, ${formatNumber(point[zone], 2)} øre pr. kilowatttime` : 'Pris mangler'}
          onChange={event => setChosen(data.series?.[event.target.valueAsNumber]?.startUTC ?? null)} />
      </div>
      <div className="chart-axis">
        {[0, 6, 12, 18].map(h => {
          const label = String(h).padStart(2, '0')
          const i = data.series!.findIndex(p => p.hourDK.slice(11, 16) === label + ':00')
          return i < 0 ? null : <span key={h} style={{ left: `${i * 100 / data.series!.length}%` }}>{label}</span>
        })}<span>24</span>
      </div>
      <div className="chart-info">
        <span>{Number.isFinite(min) ? `Lav ${formatNumber(min, 2)} · Høj ${formatNumber(max, 2)}` : 'Ingen priser'}</span>
        <button className="text-action" onClick={() => setChosen(null)}>Vis nu</button>
      </div>
      <p className="subtle">Spotpris pr. kvarter uden moms, afgifter og tariffer. Træk i grafen for at se et tidspunkt.</p>
      {data.partial && <p className="attention">Nogle kvarterer mangler.</p>}
      <p className="source">Energinet · Hentet {timeLabel(data.updatedAt)}</p>
    </div>
  )
}
