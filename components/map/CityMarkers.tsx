'use client'

import { useLayoutEffect, useRef } from 'react'
import type { Map } from 'maplibre-gl'
import type { CityWeather } from '@/lib/hooks/useCityWeather'
import { WeatherSymbol } from '@/components/dashboard/WeatherArt'
import { formatNumber } from '@/lib/display'

interface Props {
  map: Map
  cities: CityWeather[]
  selected: string
  onSelect: (name: string) => void
}

export function CityMarkers({ map, cities, selected, onSelect }: Props) {
  const container = useRef<HTMLDivElement>(null)
  // The twelve cities keep their order in the page, so choosing one never
  // moves elements around. At street zoom MapLibre shows individual stations.
  const visible = cities.filter(c => c.temperature != null)
  useLayoutEffect(() => {
    const nodes = Array.from(container.current!.children) as HTMLElement[]
    // The chosen city goes first when two labels would collide.
    const order = visible.map((_, i) => i)
      .sort((a, b) => Number(visible[b].city.name === selected) - Number(visible[a].city.name === selected))
    const place = () => {
      const shown: { x: number; y: number }[] = []
      const { clientWidth, clientHeight } = map.getContainer()
      const moving = map.isMoving()
      for (const index of order) {
        const { city } = visible[index]
        const { x, y } = map.project([city.lon, city.lat])
        const hide = x < -40 || y < -30 || x > clientWidth + 40 || y > clientHeight + 50 ||
          shown.some(p => Math.abs(x - p.x) < 82 && Math.abs(y - p.y) < 63)
        const element = nodes[index]
        element.dataset.hidden = String(hide)
        // Whole pixels are sharper at rest but would tremble during a flight.
        element.style.translate = moving ? `${x}px ${y}px` : `${Math.round(x)}px ${Math.round(y)}px`
        if (!hide) shown.push({ x, y })
      }
    }
    place()
    map.on('move', place)
    map.on('moveend', place)
    map.on('resize', place)
    return () => {
      map.off('move', place)
      map.off('moveend', place)
      map.off('resize', place)
    }
  }, [map, visible, selected])

  return (
    <div className="city-pins" ref={container}>
      {visible.map(({ city, temperature, current, station }) => (
        <button key={city.name} data-current={selected === city.name} onClick={() => onSelect(city.name)}
          title={station ? `Måling ved ${station.name} · DMI` : 'Prognose · MET Norway'}
          aria-label={`Vejr i ${city.name}, ${formatNumber(temperature, 1)} grader`}>
          <span className="pin-reading"><WeatherSymbol symbol={current?.symbol} size={23} />{Math.round(temperature!)}°</span>
          <span className="pin-name">{city.name}</span>
        </button>
      ))}
    </div>
  )
}
