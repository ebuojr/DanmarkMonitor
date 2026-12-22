'use client'

import { ChevronRight, MapPin, Wind, MoveUpRight } from 'lucide-react'
import type { CityWeather } from '@/lib/hooks/useCityWeather'
import type { WeatherResponse } from '@/lib/types/weather'
import { describeWeather } from '@/lib/forecast'
import { formatNumber, timeLabel, dateLabel } from '@/lib/display'
import { Horizon, WeatherSymbol } from '@/components/dashboard/WeatherArt'
import { WarningsWidget } from './WarningsWidget'
import { placeName } from '@/lib/i18n/source'
import { useLocale, useText } from '@/components/LocaleProvider'
import { Linked } from '@/components/ui/linked'

export function WeatherHero({ place, loading, onClick }: { place: CityWeather; loading: boolean; onClick: () => void }) {
  const locale = useLocale()
  const t = useText().weather
  const { current, temperature, wind, city, station } = place
  return (
    <button className="weather-hero" onClick={onClick}>
      <Horizon />
      <span className="hero-city"><MapPin size={16} /> <span className="sr-only">{t.seeIn}</span>{placeName(city.name, locale)}<ChevronRight size={16} /> </span>
      <span className="hero-reading">
        {temperature == null ? '–' : Math.round(temperature) + '°'}
        {current?.symbol && <span aria-hidden={!!station}><WeatherSymbol symbol={current.symbol} size={40} /></span>}
      </span>
      <span className="hero-text">
        {temperature == null ? loading ? t.loading : t.noReading : !station ? t.forecast : describeWeather(current?.symbol ?? '', locale) || 'DMI'}
        {wind != null && <span><Wind size={14} />{formatNumber(wind, 1, locale)} m/s</span>}
      </span>
    </button>
  )
}

interface Props {
  place: CityWeather
  conditions: CityWeather[]
  weather: WeatherResponse | undefined
  warningsCurrent: boolean
  loading: boolean
  onCitySelect: (name: string) => void
  onFocus: (city: CityWeather['city']) => void
}

export function WeatherWidget({ place, conditions, weather, warningsCurrent, loading, onCitySelect, onFocus }: Props) {
  const locale = useLocale()
  const t = useText().weather
  const { station, forecast, upcoming, city, current } = place
  return (
    <div className="detail-block weather-detail">
      <div className="city-select">
        <MapPin size={17} />
        <select aria-label={t.chooseCity} value={city.name} onChange={event => onCitySelect(event.target.value)}>
          {conditions.map(item => <option key={item.city.name} value={item.city.name}>{placeName(item.city.name, locale)}</option>)}
        </select>
        <button className="text-action" onClick={() => onFocus(city)}>{t.showOnMap} <MoveUpRight size={14} /></button>
      </div>
      <WarningsWidget data={weather?.data} current={warningsCurrent} loading={loading && !weather} />
      {station ? <>
        <h3>{t.latest}</h3>
        <div className="station-reading">
          <div className="large-reading">{formatNumber(station.temperature, 1, locale)}°</div>
          <div>
            {station.windSpeed != null && <p>{t.wind(formatNumber(station.windSpeed, 1, locale))}</p>}
            {station.humidity != null && <p>{t.humidity(Math.round(station.humidity))}</p>}
          </div>
        </div>
        <p className="source">DMI · {station.name} · {timeLabel(station.observedAt ?? weather?.data?.updatedAt)}</p>
      </> : !loading && <p className="subtle">{t.noStation}</p>}
      <h3>{t.hourly}</h3>
      {current?.symbol && <p className="subtle">{t.nextHour(describeWeather(current.symbol, locale))}</p>}
      {!forecast || !upcoming.length ? <p className="subtle">{loading ? t.loadingForecast : t.noForecast}</p> : <>
        <div className="hour-strip">
          {upcoming.slice(0, 5).map(hour => (
            <div key={hour.time}>
              <time dateTime={hour.time}>{timeLabel(hour.time).slice(0, 2)}</time>
              <WeatherSymbol symbol={hour.symbol} size={29} />
              <b>{Math.round(hour.temperature)}°</b>
            </div>
          ))}
        </div>
        <p className="source"><Linked text={t.source(dateLabel(forecast.issued, locale) + ' ' + timeLabel(forecast.issued))}
          to={['https://www.met.no/', 'https://creativecommons.org/licenses/by/4.0/']}/></p>
      </>}
      <h3>{t.otherCities}</h3>
      {conditions.filter(c => c.city !== city).map(item =>
        <button key={item.city.name} className="city-row" onClick={() => onCitySelect(item.city.name)}>
          <WeatherSymbol symbol={item.current?.symbol} />{placeName(item.city.name, locale)}
          <span>{item.station ? 'DMI' : item.current && t.forecast}</span>
          <b>{item.temperature == null ? '–' : Math.round(item.temperature) + '°'}</b><ChevronRight size={15}/>
        </button>
      )}
    </div>
  )
}
