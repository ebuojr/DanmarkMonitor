'use client'

import { ShieldCheck, TriangleAlert } from 'lucide-react'
import type { WeatherData } from '@/lib/types/weather'
import { timeLabel } from '@/lib/display'

export function WarningsWidget({ data, current, loading }: { data?: WeatherData | null; current: boolean; loading: boolean }) {
  if (loading) return <p className="subtle">Henter varsler…</p>
  if (!current || !data) {
    return <p className="attention">Aktuelle varsler kunne ikke bekræftes. <a className="underline" href="https://www.dmi.dk/varsler" rel="noopener noreferrer" target="_blank">Se DMI</a></p>
  }
  if (!data.warnings.length) return <p className="all-clear"><ShieldCheck size={17} />Ingen varsler fra DMI kl. {timeLabel(data.warningsCheckedAt)}</p>
  return (
    <div className="warnings">
      {data.warnings.map(w => (
        <details key={w.id} className="attention">
          <summary><TriangleAlert size={16}/>{w.event}</summary>
          {w.area && <p>{w.area}</p>}
          <p>{[w.onset, w.expires].filter(Boolean).join(' – ')}</p>
          <p>{w.description}</p>
        </details>
      ))}
    </div>
  )
}
