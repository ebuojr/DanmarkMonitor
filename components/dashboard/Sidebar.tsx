'use client'

import { useRef, useEffect } from 'react'
import { ArrowLeft, ChevronRight, CarFront, TrainFront, Plane, Ship, Zap, Wind, Newspaper, TrendingUp, TriangleAlert, X, MapPinned } from 'lucide-react'
import { DisruptionsWidget, RoadWidget } from '@/components/widgets/DisruptionsWidget'
import { ShipWidget } from '@/components/widgets/ShipWidget'
import { FlightBoard } from '@/components/widgets/FlightBoard'
import { EnergyWidget } from '@/components/widgets/EnergyWidget'
import { StatisticsSummary } from '@/components/statistics/StatisticsControls'
import { StatisticsPanel } from '@/components/statistics/StatisticsPanel'
import type { StatControls } from '@/lib/hooks/useStatistics'
import { PriceGraph } from '@/components/widgets/PriceWidget'
import { StocksWidget } from '@/components/widgets/StocksWidget'
import { NewsWidget } from '@/components/widgets/NewsWidget'
import { WeatherHero, WeatherWidget } from '@/components/widgets/WeatherWidget'
import { WeatherSymbol } from './WeatherArt'
import type { FocusTarget, LayerType } from '@/components/map/DenmarkMap'
import type { useCityWeather, CityWeather } from '@/lib/hooks/useCityWeather'
import { usePrices } from '@/lib/hooks/usePrices'
import { useEnergy } from '@/lib/hooks/useEnergy'
import { useStocks } from '@/lib/hooks/useStocks'
import { useRoadTraffic } from '@/lib/hooks/useRoadTraffic'
import { useDisruptions } from '@/lib/hooks/useDisruptions'
import { useFlightTracking } from '@/lib/hooks/useFlightTracking'
import { formatNumber } from '@/lib/display'

export const pages = {
  overview: 'Overblik', weather: 'Vejr og varsler', energy: 'El og energi',
  roadtraffic: 'Veje', transport: 'Tog og busser', flights: 'Fly og lufthavne', ships: 'Skibstrafik',
  stocks: 'Danske aktier', statistics: 'Danmark i tal',
}
export type Page = keyof typeof pages

type Weather = ReturnType<typeof useCityWeather>
interface Props {
  page: Page
  statistics: StatControls
  navigate: (page: Page) => void
  place: CityWeather
  cityWeather: Weather
  select: (city: string) => void
  focus: (target: FocusTarget) => void
  showLayer: (layer: LayerType) => void
  activeTarget: FocusTarget | null
  clearFocus: () => void
  openNews: () => void
  dismiss?: () => void
}

export function Sidebar({ page, statistics, navigate, place, cityWeather, select, focus, showLayer, activeTarget, clearFocus, openNews, dismiss }: Props) {
  const titleRef = useRef<HTMLHeadingElement>(null)
  const previous = useRef(page)
  useEffect(() => {
    if (previous.current !== page) titleRef.current?.focus({ preventScroll: true })
    previous.current = page
  }, [page])
  const mapList = { onFocus: focus, activeTarget }
  const isLayer = page === 'flights' || page === 'ships' || page === 'energy' || page === 'roadtraffic' || page === 'transport'
  return (
    <>
      {(page !== 'overview' || dismiss) && (
        <div className="panel-title">
          {page !== 'overview' && <button className="icon-btn" onClick={() => navigate('overview')} aria-label="Tilbage til overblik"><ArrowLeft size={20} /></button>}
          <h2 tabIndex={-1} ref={titleRef}>{pages[page]}</h2>
          {isLayer && <button className="text-action" aria-label="Vis lag" onClick={() => showLayer(page)}><MapPinned size={16}/><span>Vis lag</span></button>}
          {dismiss && page === 'statistics' && <button className="text-action" aria-label="Vis statistikkort" onClick={dismiss}><MapPinned size={16}/><span>Vis kort</span></button>}
          {dismiss && <button className="icon-btn" onClick={dismiss} aria-label="Luk overblik"><X size={19}/></button>}
        </div>
      )}
      <div key={page} className={page === 'overview' ? 'overview' : 'details'}>
        {page === 'overview' && <>
          {!dismiss && <h2 className="sr-only" ref={titleRef} tabIndex={-1}>Overblik</h2>}
          <WeatherHero place={place} loading={cityWeather.loading} onClick={() => navigate('weather')} />
          <WarningNotice weather={cityWeather} onClick={() => navigate('weather')} />
          <PowerSummary open={() => navigate('energy')} zone={place.city.zone} />
          <StatisticsSummary open={() => navigate('statistics')} />
          <TrafficSummary navigate={navigate} />
          <section className="summary-card headlines">
            <button className="summary-head" onClick={openNews}>
              <Newspaper size={18} /><b>Seneste nyt</b><span>Læs nyheder</span><ChevronRight size={15}/>
            </button>
            <NewsWidget limit={3} />
          </section>
          <MarketSummary open={() => navigate('stocks')} />
          <div className="sources-link">
            <a href="https://github.com/ebuojr/DanmarkMonitor" target="_blank" rel="noopener noreferrer">DanmarkMonitor på GitHub</a>
            <span>Vejr · DMI og <a href="https://www.met.no/" target="_blank" rel="noopener noreferrer">MET Norway</a></span>
          </div>
        </>}
        {page === 'weather' &&
          <WeatherWidget key={place.city.name} place={place} conditions={cityWeather.conditions}
            loading={cityWeather.loading} weather={cityWeather.weather.data} warningsCurrent={cityWeather.warningsCurrent} onCitySelect={select}
            onFocus={city => focus({ kind: 'point', lon: city.lon, lat: city.lat, zoom: 10 })} />}
        {page === 'energy' && <EnergyWidget {...mapList} initialZone={place.city.zone} />}
        {page === 'transport' && <DisruptionsWidget {...mapList} />}
        {page === 'roadtraffic' && <RoadWidget {...mapList}/>}
        {page === 'flights' && <FlightBoard {...mapList} onClear={clearFocus} />}
        {page === 'ships' && <ShipWidget {...mapList}/>}
        {page === 'statistics' && <StatisticsPanel {...statistics} />}
        {page === 'stocks' && <StocksWidget />}
      </div>
    </>
  )
}

function WarningNotice({ weather, onClick }: { weather: Weather; onClick: () => void }) {
  const { data, isLoading } = weather.weather
  const warnings = data?.data?.warnings
  const unavailable = !weather.warningsCurrent
  if (isLoading || (!unavailable && !warnings?.length)) return null
  return (
    <button className="attention warning-notice" onClick={onClick}>
      <TriangleAlert size={18}/><span>{unavailable ? 'DMI-varsler utilgængelige' : warnings?.[0].event}</span><ChevronRight size={16}/>
    </button>
  )
}

function PowerSummary({ open, zone }: { open: () => void; zone: 'dk1' | 'dk2' }) {
  const prices = usePrices()
  const energy = useEnergy()
  const data = !prices.error && prices.data?.data
  const price = data && data.current
  const power = !energy.error && energy.data?.data
  const pct = power ? power.renewablesPct : null
  return (
    <button className="summary-card power-summary" onClick={open}>
      <span className="summary-head"><Zap size={18} className="power-icon"/><b>Elpriser</b><span>øre/kWh</span><ChevronRight size={16} /></span>
      <span className="energy-grid">
        {price ? (['dk1','dk2'] as const).map(zone => (
          <span key={zone}><small>{zone === 'dk1' ? 'Vest · DK1' : 'Øst · DK2'}</small><strong>{formatNumber(price[zone], 2)}</strong></span>
        )) : <span className="subtle col-span-2">{prices.isLoading ? 'Henter priser…' : 'Aktuel spotpris mangler'}</span>}
        {data && <PriceGraph data={data} zone={zone} />}
      </span>
      <span className="production"><Wind size={17} />Vind og sol
        <span className="progress">{pct != null && <i style={{ width: Math.min(100, Math.max(0, pct)) + '%' }} />}</span>
        <b>{pct == null ? '–' : pct + ' %'}</b>
      </span>
    </button>
  )
}

function TrafficSummary({ navigate }: Pick<Props, 'navigate'>) {
  const roads = useRoadTraffic()
  const transit = useDisruptions()
  const { live } = useFlightTracking()
  const items = [
    { page: 'roadtraffic', title: 'Vejmeldinger', Icon: CarFront, count: roads.error ? null : roads.data?.data?.features.length, partial: roads.data?.data?.partial },
    { page: 'transport', title: 'Tog og busser', Icon: TrainFront, count: transit.error ? null : transit.data?.data?.disruptions.length, partial: transit.data?.data?.partial || transit.data?.data?.capped },
    { page: 'flights', title: 'Fly og lufthavne', Icon: Plane, count: live?.aircraft.length, partial: false },
    { page: 'ships', title: 'Skibstrafik', Icon: Ship, count: 'Se på kort', partial: false },
  ] as const
  return (
    <section className="summary-card traffic">
      <h3>Trafik</h3>
      <div>
        {items.map(({ page, title, Icon, count, partial }) =>
          <button key={page} onClick={() => navigate(page)}>
            <Icon size={17} /><span>{title}</span>
            <b>{count == null ? <><span aria-hidden>–</span><span className="sr-only">Ukendt antal</span></> : <>
              {count}{partial && '+'}
              {page === 'transport' && (count === 1 && !partial ? ' melding' : ' meldinger')}
              {page === 'flights' && ' i luften'}
            </>}</b><ChevronRight size={16}/>
          </button>)}
      </div>
    </section>
  )
}

function MarketSummary({ open }: { open: () => void }) {
  const { data, error } = useStocks()
  const index = !error && data?.data?.stocks.find(s => s.symbol === '^OMXC25')
  return (
    <button className="summary-card market-summary" onClick={open}>
      <TrendingUp size={18}/><b>OMXC25</b>
      {index && <><span>{formatNumber(index.price, 2)}</span>
        <small className={index.changePercent < 0 ? 'negative' : 'positive'}>{index.changePercent > 0 ? '+' : ''}{formatNumber(index.changePercent, 2)} %</small></>}
      <ChevronRight size={16}/>
    </button>
  )
}

export function PocketSummary({ place, cityWeather, navigate, openNews }: Pick<Props, 'place' | 'cityWeather' | 'navigate' | 'openNews'>) {
  const prices = usePrices()
  const current = prices.error ? null : prices.data?.data?.current
  const warnings = cityWeather.warningsCurrent ? cityWeather.weather.data?.data?.warnings : null
  const zone = place.city.zone
  return (
    <div className="pocket glass">
      <button className="pocket-open" onClick={() => navigate('overview')} aria-haspopup="dialog">
        <i />
        <span><span className="sr-only">Åbn overblik. </span><WeatherSymbol symbol={place.current?.symbol} size={26} />{place.city.name} <b>{place.temperature == null ? '–' : Math.round(place.temperature) + '°'}</b></span>
        {!cityWeather.warningsCurrent && !cityWeather.weather.isLoading ? <span className="alert-count"><TriangleAlert size={16}/>Tjek varsler</span>
          : warnings?.length ? <span className="alert-count"><TriangleAlert size={16}/>{warnings.length} {warnings.length === 1 ? 'varsel' : 'varsler'}</span>
          : current?.[zone] != null ? <span title="Spotpris i øre pr. kWh"><Zap size={15} className="power-icon"/><span className="sr-only">Spotpris </span>{zone.toUpperCase()} <b>{formatNumber(current[zone], 1)} øre</b><span className="sr-only"> pr. kWh</span></span>
          : <span>Overblik</span>}
        <ChevronRight size={16}/>
      </button>
      <button className="pocket-news" onClick={openNews} aria-haspopup="dialog" aria-label="Nyheder"><Newspaper size={20}/></button>
    </div>
  )
}
