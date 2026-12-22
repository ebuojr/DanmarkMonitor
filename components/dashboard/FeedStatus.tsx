'use client'

import { Popover } from '@base-ui/react/popover'
import { X } from 'lucide-react'
import { usePrices } from '@/lib/hooks/usePrices'
import { useWeather } from '@/lib/hooks/useWeather'
import { useNews } from '@/lib/hooks/useNews'
import { useEnergy } from '@/lib/hooks/useEnergy'
import { useDisruptions } from '@/lib/hooks/useDisruptions'
import { useFlightTracking } from '@/lib/hooks/useFlightTracking'
import { useRoadTraffic } from '@/lib/hooks/useRoadTraffic'
import { useStocks } from '@/lib/hooks/useStocks'
import { dateLabel, timeLabel } from '@/lib/display'
import type { CityWeather, useCityWeather } from '@/lib/hooks/useCityWeather'
import { placeName } from '@/lib/i18n/source'
import { useLocale, useText } from '@/components/LocaleProvider'
import { Linked } from '@/components/ui/linked'

export function FeedStatus({ place, cityWeather }: { place: CityWeather; cityWeather: ReturnType<typeof useCityWeather> }) {
  const t = useText().feeds
  const { online, warningsCurrent, weather: { data, isLoading } } = cityWeather
  const ready = Boolean(warningsCurrent && data?.data?.stationsAvailable && !data.data.partial && place.station)
  const label = !online ? t.offline : ready ? t.live : isLoading ? t.loading : t.status
  return (
    <Popover.Root>
      <Popover.Trigger className="live-status" data-online={ready} aria-label={`${label} · ${t.see}`}>
        <i /><span>{label}</span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner className="popover-position" sideOffset={10} collisionPadding={12}>
          <Popover.Popup className="feed-menu glass">
            <div className="menu-head">
              <Popover.Title>{t.title}</Popover.Title>
              <Popover.Close className="icon-btn" aria-label={t.close}><X size={18}/></Popover.Close>
            </div>
            <Popover.Description className="subtle">
              {online ? t.online : t.noConnection}
            </Popover.Description>
            <FeedList place={place} warningsCurrent={warningsCurrent} />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}

// Only subscribe to normally hidden feeds while the source details are open.
// SWR shares the same cache and revalidation windows as the cards and map.
function FeedList({ place, warningsCurrent }: { place: CityWeather; warningsCurrent: boolean }) {
  const locale = useLocale()
  const { feeds: t, statistics } = useText()
  const weather = useWeather(), prices = usePrices(), energy = useEnergy()
  const traffic = useRoadTraffic(), transit = useDisruptions(), flights = useFlightTracking()
  const news = useNews(), market = useStocks()
  const list = [
    { label: t.observations, name: 'DMI', status: weather, partial: weather.data?.data?.partial, time: weather.data?.data?.stationsAvailable ? weather.data.data.updatedAt : undefined },
    { label: t.warnings, name: 'DMI', status: weather, time: warningsCurrent ? weather.data?.data?.warningsCheckedAt : undefined },
    { label: t.prices, name: 'Energinet', status: prices, partial: prices.data?.data?.partial, time: prices.data?.data?.updatedAt },
    { label: t.production, name: 'Energinet', status: energy, partial: energy.data?.data?.partial, time: energy.data?.data?.updatedAt },
    { label: t.roads, name: t.roadAgency, status: traffic, partial: traffic.data?.data?.partial, time: traffic.data?.updatedAt },
    { label: t.transit, name: 'Rejseplanen', status: transit, partial: transit.data?.data?.partial, time: transit.data?.updatedAt },
    { label: t.aircraft, name: 'adsb.lol', status: { isLoading: flights.loading, error: flights.error }, time: flights.live?.updatedAt },
    { label: t.news, name: news.data?.data?.provider ?? 'Wallnot', status: news, partial: news.data?.data?.partial, time: news.data?.data?.updatedAt },
    { label: t.stocks, name: 'Yahoo Finance', status: market, partial: market.data?.data?.partial, time: market.data?.data?.updatedAt },
  ]
  return (
    <div className="feed-list">
      {list.map(({ label, name, status, partial, time }) =>
        <div key={label} className="feed-row">
          <span>{label}<small>{name}</small></span>
          {status.isLoading ? t.fetching : status.error || !time ? t.unavailable :
            <span>{partial && t.partial}{timeLabel(time)}</span>}
        </div>)}
      <p className="source"><Linked to={['https://api.met.no/weatherapi/locationforecast/2.0/documentation', 'https://creativecommons.org/licenses/by/4.0/']}
        text={t.forecast(placeName(place.city.name, locale), place.forecast ? dateLabel(place.forecast.issued, locale) + ' ' + timeLabel(place.forecast.issued) : t.unavailable)}/></p>
      <p className="source">{t.positions}</p>
      <p className="source"><Linked text={t.statistics} to={[statistics.tableUrl, 'https://datafordeler.dk/vejledning/brugervilkaar/kds-geografiske-data/']}/></p>
      <p className="source"><Linked text={t.ships} to={['https://openwaters.io/ais/', 'https://www.aishub.net', 'http://aisdata.ais.dk/']}/></p>
      <p className="source">{t.flights}</p>
    </div>
  )
}
