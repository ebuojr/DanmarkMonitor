'use client'

import { ChevronRight, MapPin, Wind, MoveUpRight } from 'lucide-react'
import type { CityWeather } from '@/lib/hooks/useCityWeather'
import type { WeatherResponse } from '@/lib/types/weather'
import { describeWeather } from '@/lib/forecast'
import { formatNumber, timeLabel, dateLabel } from '@/lib/display'
import { Horizon, WeatherSymbol } from '@/components/dashboard/WeatherArt'
import { WarningsWidget } from './WarningsWidget'

export function WeatherHero({ place, loading, onClick }: { place: CityWeather; loading: boolean; onClick: () => void }) {
  const { current, temperature, wind, city, station } = place
  return (
    <button className="weather-hero" onClick={onClick}>
      <Horizon />
      <span className="hero-city"><MapPin size={16} /> <span className="sr-only">Se vejret i </span>{city.name}<ChevronRight size={16} /> </span>
      <span className="hero-reading">
        {temperature == null ? '–' : Math.round(temperature) + '°'}
        {current?.symbol && <span aria-hidden={!!station}><WeatherSymbol symbol={current.symbol} size={40} /></span>}
      </span>
      <span className="hero-text">
        {temperature == null ? loading ? 'Henter vejret…' : 'Ingen måling' : !station ? 'Prognose' : describeWeather(current?.symbol ?? '') || 'DMI'}
        {wind != null && <span><Wind size={14} />{formatNumber(wind, 1)} m/s</span>}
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
  const { station, forecast, upcoming, city, current } = place
  return (
    <div className="detail-block weather-detail">
      <div className="city-select">
        <MapPin size={17} />
        <select aria-label="Vælg by" value={city.name} onChange={event => onCitySelect(event.target.value)}>
          {conditions.map(item => <option key={item.city.name}>{item.city.name}</option>)}
        </select>
        <button className="text-action" onClick={() => onFocus(city)}>Vis på kort <MoveUpRight size={14} /></button>
      </div>
      <WarningsWidget data={weather?.data} current={warningsCurrent} loading={loading && !weather} />
      {station ? <>
        <h3>Seneste måling</h3>
        <div className="station-reading">
          <div className="large-reading">{formatNumber(station.temperature, 1)}°</div>
          <div>
            {station.windSpeed != null && <p>Vind {formatNumber(station.windSpeed, 1)} m/s</p>}
            {station.humidity != null && <p>Luftfugtighed {Math.round(station.humidity)} %</p>}
          </div>
        </div>
        <p className="source">DMI · {station.name} · {timeLabel(station.observedAt ?? weather?.data?.updatedAt)}</p>
      </> : !loading && <p className="subtle">Der er ingen nyere DMI-måling inden for 30 km.</p>}
      <h3>Timeprognose</h3>
      {current?.symbol && <p className="subtle">{describeWeather(current.symbol)} den næste time</p>}
      {!forecast || !upcoming.length ? <p className="subtle">{loading ? 'Henter prognosen…' : 'Prognosen er ikke tilgængelig.'}</p> : <>
        <div className="hour-strip">
          {upcoming.slice(0, 5).map(hour => (
            <div key={hour.time}>
              <time dateTime={hour.time}>{timeLabel(hour.time).slice(0, 2)}</time>
              <WeatherSymbol symbol={hour.symbol} size={29} />
              <b>{Math.round(hour.temperature)}°</b>
            </div>
          ))}
        </div>
        <p className="source">Prognose fra <a href="https://www.met.no/" target="_blank" rel="noopener noreferrer">MET Norway</a>
          {' · '}{dateLabel(forecast.issued)} {timeLabel(forecast.issued)} · Afrundet · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a></p>
      </>}
      <h3>Andre byer</h3>
      {conditions.filter(c => c.city !== city).map(item =>
        <button key={item.city.name} className="city-row" onClick={() => onCitySelect(item.city.name)}>
          <WeatherSymbol symbol={item.current?.symbol} />{item.city.name}
          <span>{item.station ? 'DMI' : item.current && 'Prognose'}</span>
          <b>{item.temperature == null ? '–' : Math.round(item.temperature) + '°'}</b><ChevronRight size={15}/>
        </button>
      )}
    </div>
  )
}
