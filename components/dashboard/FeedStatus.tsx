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

export function FeedStatus({ place, cityWeather }: { place: CityWeather; cityWeather: ReturnType<typeof useCityWeather> }) {
  const { online, warningsCurrent, weather: { data, isLoading } } = cityWeather
  const ready = Boolean(warningsCurrent && data?.data?.stationsAvailable && !data.data.partial && place.station)
  const label = !online ? 'Offline' : ready ? 'Live' : isLoading ? 'Henter' : 'Status'
  return (
    <Popover.Root>
      <Popover.Trigger className="live-status" data-online={ready} aria-label={`${label} · Se datakilder`}>
        <i /><span>{label}</span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner className="popover-position" sideOffset={10} collisionPadding={12}>
          <Popover.Popup className="feed-menu glass">
            <div className="menu-head">
              <Popover.Title>Datakilder</Popover.Title>
              <Popover.Close className="icon-btn" aria-label="Luk datakilder"><X size={18}/></Popover.Close>
            </div>
            <Popover.Description className="subtle">
              {online ? 'Seneste måling eller hentning i dansk tid.' : 'Du er offline. Data opdateres, når forbindelsen er tilbage.'}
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
  const weather = useWeather(), prices = usePrices(), energy = useEnergy()
  const traffic = useRoadTraffic(), transit = useDisruptions(), flights = useFlightTracking()
  const news = useNews(), market = useStocks()
  const list = [
    { label: 'Målinger', name: 'DMI', status: weather, partial: weather.data?.data?.partial, time: weather.data?.data?.stationsAvailable ? weather.data.data.updatedAt : undefined },
    { label: 'Vejrvarsler', name: 'DMI', status: weather, time: warningsCurrent ? weather.data?.data?.warningsCheckedAt : undefined },
    { label: 'Spotpriser', name: 'Energinet', status: prices, partial: prices.data?.data?.partial, time: prices.data?.data?.updatedAt },
    { label: 'Elproduktion', name: 'Energinet', status: energy, partial: energy.data?.data?.partial, time: energy.data?.data?.updatedAt },
    { label: 'Veje', name: 'Vejdirektoratet', status: traffic, partial: traffic.data?.data?.partial, time: traffic.data?.updatedAt },
    { label: 'Trafikmeldinger', name: 'Rejseplanen', status: transit, partial: transit.data?.data?.partial, time: transit.data?.updatedAt },
    { label: 'Fly i området', name: 'adsb.lol', status: { isLoading: flights.loading, error: flights.error }, time: flights.live?.updatedAt },
    { label: 'Nyheder', name: news.data?.data?.provider ?? 'Wallnot', status: news, partial: news.data?.data?.partial, time: news.data?.data?.updatedAt },
    { label: 'Aktier', name: 'Yahoo Finance', status: market, partial: market.data?.data?.partial, time: market.data?.data?.updatedAt },
  ]
  return (
    <div className="feed-list">
      {list.map(({ label, name, status, partial, time }) =>
        <div key={label} className="feed-row">
          <span>{label}<small>{name}</small></span>
          {status.isLoading ? 'Henter…' : status.error || !time ? 'Utilgængelig' :
            <span>{partial && 'Delvis · '}{timeLabel(time)}</span>}
        </div>)}
      <p className="source">Timeprognose for {place.city.name} fra <a href="https://api.met.no/weatherapi/locationforecast/2.0/documentation" target="_blank" rel="noopener noreferrer">MET Norway</a>
        {' · '}{place.forecast ? dateLabel(place.forecast.issued) + ' ' + timeLabel(place.forecast.issued) : 'Utilgængelig'}
        {' · '}Afrundet · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a></p>
      <p className="source">Tog og busser vises med beregnede positioner. Solparker, metro og letbaner kommer fra OpenStreetMap. Vindmølleparker kommer fra Energistyrelsen, Vindmølleindustrien og 4C Offshore.</p>
      <p className="source">Danmark i tal · <a href="https://www.statistikbanken.dk/" target="_blank" rel="noopener noreferrer">Danmarks Statistik</a> og
        {' '}<a href="https://datafordeler.dk/vejledning/brugervilkaar/kds-geografiske-data/" target="_blank" rel="noopener noreferrer">Klimadatastyrelsen, DAGI</a>.
        {' '}Tællerne er beregnede skøn.</p>
      <p className="source">Skibe i realtid fra <a href="https://openwaters.io/ais/" target="_blank" rel="noopener noreferrer">Open Waters AIS</a>, <a href="https://www.aishub.net" target="_blank" rel="noopener noreferrer">AISHub</a>, aisstream.io, BarentsWatch (NLOD) og Fintraffic (CC BY 4.0). Falder kilden ud, vises en optaget dag fra <a href="http://aisdata.ais.dk/" target="_blank" rel="noopener noreferrer">Søfartsstyrelsen</a>.</p>
      <p className="source">Flytavler fra København, Billund og Aarhus Lufthavn. Lufthavnspositioner fra OurAirports. Typiske flyruter fra adsbdb.</p>
    </div>
  )
}
