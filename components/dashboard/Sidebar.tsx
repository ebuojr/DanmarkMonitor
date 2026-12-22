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
import type { Dictionary } from '@/lib/i18n/locale'
import { placeName, warningEvent } from '@/lib/i18n/source'
import { routes, subpages } from '@/lib/routes'
import { LanguageLink } from '@/components/LanguageLink'
import { useLocale, useText } from '@/components/LocaleProvider'
import { Linked } from '@/components/ui/linked'

export type Page = keyof Dictionary['pages']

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
  const locale = useLocale()
  const { overview: t, pages, links } = useText()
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
          {page !== 'overview' && <button className="icon-btn" onClick={() => navigate('overview')} aria-label={t.back}><ArrowLeft size={20} /></button>}
          <h2 tabIndex={-1} ref={titleRef}>{pages[page]}</h2>
          {isLayer && <button className="text-action" aria-label={t.showLayer} onClick={() => showLayer(page)}><MapPinned size={16}/><span>{t.showLayer}</span></button>}
          {dismiss && page === 'statistics' && <button className="text-action" aria-label={t.showStatisticsMap} onClick={dismiss}><MapPinned size={16}/><span>{t.showMap}</span></button>}
          {dismiss && <button className="icon-btn" onClick={dismiss} aria-label={t.close}><X size={19}/></button>}
        </div>
      )}
      <div key={page} className={page === 'overview' ? 'overview' : 'details'}>
        {page === 'overview' && <>
          {!dismiss && <h2 className="sr-only" ref={titleRef} tabIndex={-1}>{pages.overview}</h2>}
          <WeatherHero place={place} loading={cityWeather.loading} onClick={() => navigate('weather')} />
          <WarningNotice weather={cityWeather} onClick={() => navigate('weather')} />
          <PowerSummary open={() => navigate('energy')} zone={place.city.zone} />
          <StatisticsSummary open={() => navigate('statistics')} />
          <TrafficSummary navigate={navigate} />
          <section className="summary-card headlines">
            <button className="summary-head" onClick={openNews}>
              <Newspaper size={18} /><b>{t.latestNews}</b><span>{t.readNews}</span><ChevronRight size={15}/>
            </button>
            <NewsWidget limit={3} />
          </section>
          <MarketSummary open={() => navigate('stocks')} />
          {/* The phone's top bar has no room for the language. */}
          {dismiss && <LanguageLink variant="row" className="summary-card market-summary"/>}
          <nav className="page-links" aria-label={links.title}>
            {subpages.map(topic => <a key={topic} href={routes[topic][locale]}>{links[topic]}</a>)}
          </nav>
          <div className="sources-link">
            <a href="https://github.com/ebuojr/DanmarkMonitor" target="_blank" rel="noopener noreferrer">{t.github}</a>
            <span><Linked text={t.weatherSource} to={['https://www.met.no/']}/></span>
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
  const locale = useLocale()
  const t = useText().overview
  const { data, isLoading } = weather.weather
  const warnings = data?.data?.warnings
  const unavailable = !weather.warningsCurrent
  if (isLoading || (!unavailable && !warnings?.length)) return null
  const { text, lang } = unavailable ? { text: t.warningsUnavailable } : warningEvent(warnings![0].event, locale)
  return (
    <button className="attention warning-notice" onClick={onClick}>
      <TriangleAlert size={18}/><span lang={lang}>{text}</span><ChevronRight size={16}/>
    </button>
  )
}

function PowerSummary({ open, zone }: { open: () => void; zone: 'dk1' | 'dk2' }) {
  const locale = useLocale()
  const { overview: t, percent } = useText()
  const prices = usePrices()
  const energy = useEnergy()
  const data = !prices.error && prices.data?.data
  const price = data && data.current
  const power = !energy.error && energy.data?.data
  const pct = power ? power.renewablesPct : null
  return (
    <button className="summary-card power-summary" onClick={open}>
      <span className="summary-head"><Zap size={18} className="power-icon"/><b>{t.prices}</b><span>øre/kWh</span><ChevronRight size={16} /></span>
      <span className="energy-grid">
        {price ? (['dk1','dk2'] as const).map(zone => (
          <span key={zone}><small>{zone === 'dk1' ? t.west : t.east}</small><strong>{formatNumber(price[zone], 2, locale)}</strong></span>
        )) : <span className="subtle col-span-2">{prices.isLoading ? t.loadingPrices : t.priceMissing}</span>}
        {data && <PriceGraph data={data} zone={zone} />}
      </span>
      <span className="production"><Wind size={17} />{t.windAndSun}
        <span className="progress">{pct != null && <i style={{ width: Math.min(100, Math.max(0, pct)) + '%' }} />}</span>
        <b>{pct == null ? '–' : percent(pct)}</b>
      </span>
    </button>
  )
}

function TrafficSummary({ navigate }: Pick<Props, 'navigate'>) {
  const t = useText().overview
  const roads = useRoadTraffic()
  const transit = useDisruptions()
  const { live } = useFlightTracking()
  const items = [
    { page: 'roadtraffic', title: t.roads, Icon: CarFront, count: roads.error ? null : roads.data?.data?.features.length, partial: roads.data?.data?.partial },
    { page: 'transport', title: t.transit, Icon: TrainFront, count: transit.error ? null : transit.data?.data?.disruptions.length, partial: transit.data?.data?.partial || transit.data?.data?.capped },
    { page: 'flights', title: t.flights, Icon: Plane, count: live?.aircraft.length, partial: false },
    { page: 'ships', title: t.ships, Icon: Ship, count: t.seeOnMap, partial: false },
  ] as const
  return (
    <section className="summary-card traffic">
      <h3>{t.traffic}</h3>
      <div>
        {items.map(({ page, title, Icon, count, partial }) =>
          <button key={page} onClick={() => navigate(page)}>
            <Icon size={17} /><span>{title}</span>
            <b>{count == null ? <><span aria-hidden>–</span><span className="sr-only">{t.unknownCount}</span></> : <>
              {count}{partial && '+'}
              {page === 'transport' && t.notices(count, !!partial)}
              {page === 'flights' && t.airborne}
            </>}</b><ChevronRight size={16}/>
          </button>)}
      </div>
    </section>
  )
}

function MarketSummary({ open }: { open: () => void }) {
  const locale = useLocale()
  const { percent } = useText()
  const { data, error } = useStocks()
  const index = !error && data?.data?.stocks.find(s => s.symbol === '^OMXC25')
  return (
    <button className="summary-card market-summary" onClick={open}>
      <TrendingUp size={18}/><b>OMXC25</b>
      {index && <><span>{formatNumber(index.price, 2, locale)}</span>
        <small className={index.changePercent < 0 ? 'negative' : 'positive'}>{index.changePercent > 0 ? '+' : ''}{percent(formatNumber(index.changePercent, 2, locale))}</small></>}
      <ChevronRight size={16}/>
    </button>
  )
}

export function PocketSummary({ place, cityWeather, navigate, openNews }: Pick<Props, 'place' | 'cityWeather' | 'navigate' | 'openNews'>) {
  const locale = useLocale()
  const { overview: t, pages, shell } = useText()
  const prices = usePrices()
  const current = prices.error ? null : prices.data?.data?.current
  const warnings = cityWeather.warningsCurrent ? cityWeather.weather.data?.data?.warnings : null
  const zone = place.city.zone
  return (
    <div className="pocket glass">
      <button className="pocket-open" onClick={() => navigate('overview')} aria-haspopup="dialog">
        <i />
        <span><span className="sr-only">{t.open}</span><WeatherSymbol symbol={place.current?.symbol} size={26} />{placeName(place.city.name, locale)} <b>{place.temperature == null ? '–' : Math.round(place.temperature) + '°'}</b></span>
        {!cityWeather.warningsCurrent && !cityWeather.weather.isLoading ? <span className="alert-count"><TriangleAlert size={16}/>{t.checkWarnings}</span>
          : warnings?.length ? <span className="alert-count"><TriangleAlert size={16}/>{t.warnings(warnings.length)}</span>
          : current?.[zone] != null ? <span title={t.spotPriceHint}><Zap size={15} className="power-icon"/><span className="sr-only">{t.spotPrice}</span>{zone.toUpperCase()} <b>{formatNumber(current[zone], 1, locale)} øre</b><span className="sr-only">{t.perKwh}</span></span>
          : <span>{pages.overview}</span>}
        <ChevronRight size={16}/>
      </button>
      <button className="pocket-news" onClick={openNews} aria-haspopup="dialog" aria-label={shell.news}><Newspaper size={20}/></button>
    </div>
  )
}
