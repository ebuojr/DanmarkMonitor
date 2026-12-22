import { connection } from 'next/server'
import { fetchElectricityPrices } from '@/lib/api/prices'
import { content } from '@/lib/content'
import { formatNumber, fullDateLabel, timeLabel } from '@/lib/display'
import type { Locale } from '@/lib/i18n/locale'
import { isInHour, priceHours, priceRange, type PriceHour, type Zone } from '@/lib/price-hours'
import type { PriceData } from '@/lib/types/prices'
import { ContentPage } from './ContentPage'

const zones: Zone[] = ['dk1', 'dk2']

/** Today's spot prices. Made for each request, so that "today" and "now" are never yesterday's. */
export async function PricesPage({ locale }: { locale: Locale }) {
  await connection()
  const t = content[locale].prices
  const data = await fetchElectricityPrices().catch(error => {
    console.error('[prices page]', error)
    return null
  })
  if (!data?.series?.length) return <ContentPage topic="prices" locale={locale} lead={[t.unavailable]}/>

  const { current } = data
  const date = fullDateLabel(data.series[0].startUTC!, locale)
  const { dk1 = null, dk2 = null } = current ?? {}
  const amount = (value: number) => formatNumber(value, 2, locale)
  const lead = dk1 !== null && dk2 !== null ? t.now(timeLabel(current?.startUTC), amount(dk1), amount(dk2), date)
    : dk1 !== null ? t.nowOne(timeLabel(current?.startUTC), amount(dk1), 'west', date)
    : dk2 !== null ? t.nowOne(timeLabel(current?.startUTC), amount(dk2), 'east', date)
    : t.nowMissing(date)
  return (
    <ContentPage topic="prices" locale={locale} lead={data.partial ? [lead, t.partial] : [lead]}>
      <PriceTables data={data} date={date} locale={locale}/>
    </ContentPage>
  )
}

export function PriceTables({ data, date, locale }: { data: PriceData; date: string; locale: Locale }) {
  const t = content[locale].prices
  const { current } = data
  const hours = priceHours(data.series)
  const ranges = zones.map(zone => priceRange(hours, zone))
  const amount = (value?: number | null) => value == null ? <><span aria-hidden>–</span><span className="sr-only">{t.missing}</span></> : formatNumber(value, 2, locale)
  const time = (hour: PriceHour) => hour.repeat ? `${hour.label} (${t[hour.repeat]})` : hour.label
  const extreme = (kind: 'low' | 'high') => (
    <tr>
      <th scope="row">{t[kind]}</th>
      {ranges.map((range, i) => <td key={zones[i]}>{amount(range?.[kind][zones[i]])}{range && <small>{time(range[kind])}</small>}</td>)}
    </tr>
  )
  const columns = <><th scope="col">{t.west}</th><th scope="col">{t.east}</th></>
  return <>
    <table className="doc-table">
      <caption>{t.overview(date)}<small>{t.unit}</small></caption>
      <thead><tr><th scope="col">{t.price}</th>{columns}</tr></thead>
      <tbody>
        <tr>
          <th scope="row">{t.current}{current && <small>{timeLabel(current.startUTC)}</small>}</th>
          {zones.map(zone => <td key={zone}>{amount(current?.[zone])}</td>)}
        </tr>
        {extreme('low')}
        {extreme('high')}
        <tr><th scope="row">{t.average}</th>{ranges.map((range, i) => <td key={zones[i]}>{amount(range?.average)}</td>)}</tr>
      </tbody>
    </table>
    <h2>{t.hourly}</h2>
    <table className="doc-table doc-rows">
      <caption>{t.hourlyCaption(date)}</caption>
      <thead><tr><th scope="col">{t.hour}</th>{columns}</tr></thead>
      <tbody>
        {hours.map(hour => (
          <tr key={hour.startUTC} aria-current={isInHour(hour, current) ? 'time' : undefined}>
            <th scope="row"><time dateTime={hour.startUTC}>{hour.label}</time>{hour.repeat && <small>{t[hour.repeat]}</small>}</th>
            {zones.map(zone => <td key={zone}>{amount(hour[zone])}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  </>
}
