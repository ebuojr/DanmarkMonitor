'use client'

import { ShieldCheck, TriangleAlert } from 'lucide-react'
import type { WeatherData } from '@/lib/types/weather'
import { timeLabel } from '@/lib/display'
import { sourceTime, warningArea, warningEvent } from '@/lib/i18n/source'
import { useDanishSource, useLocale, useText } from '@/components/LocaleProvider'
import { Linked } from '@/components/ui/linked'

export function WarningsWidget({ data, current, loading }: { data?: WeatherData | null; current: boolean; loading: boolean }) {
  const locale = useLocale()
  const danish = useDanishSource()
  const { weather: t, inDanish } = useText()
  if (loading) return <p className="subtle">{t.loadingWarnings}</p>
  if (!current || !data) {
    return <p className="attention"><Linked className="underline" text={t.unconfirmed} to={['https://www.dmi.dk/varsler']}/></p>
  }
  if (!data.warnings.length) return <p className="all-clear"><ShieldCheck size={17} />{t.allClear(timeLabel(data.warningsCheckedAt))}</p>
  return (
    <div className="warnings">
      {data.warnings.map(w => {
        const event = warningEvent(w.event, locale)
        const area = warningArea(w.area, locale)
        const times = [w.onset, w.expires].filter(Boolean).map(time => sourceTime(time, locale))
        return (
          <details key={w.id} className="attention">
            <summary lang={event.lang}><TriangleAlert size={16}/>{event.text}</summary>
            {area.text && <p lang={area.lang}>{area.text}</p>}
            <p lang={times.find(time => time.lang)?.lang}>{times.map(time => time.text).join(' – ')}</p>
            <p lang={danish}>{w.description}</p>
          </details>
        )
      })}
      {danish && <p className="source">DMI · {inDanish}</p>}
    </div>
  )
}
