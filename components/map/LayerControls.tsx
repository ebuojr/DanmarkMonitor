'use client'

import { useState } from 'react'
import { CloudSun, Zap, TrainFront, CarFront, Plane, SlidersHorizontal, Ship, ChartNoAxesColumn, Layers, X } from 'lucide-react'
import { Popover } from '@base-ui/react/popover'
import { SHIP_TYPES } from '@/lib/ships'
import { VEHICLE_TYPES, ROAD_CATEGORIES } from '@/lib/map/palette'
import type { VehicleType } from '@/lib/types/transport'
import type { LayerType } from './DenmarkMap'
import { MapStyleToggle, type StyleProps } from './MapStyleToggle'
import { useText } from '@/components/LocaleProvider'
import { LanguageLink } from '@/components/LanguageLink'

const layers = [
  { id: 'weather', Icon: CloudSun },
  { id: 'transport', Icon: TrainFront },
  { id: 'roadtraffic', Icon: CarFront },
  { id: 'flights', Icon: Plane },
  { id: 'ships', Icon: Ship },
  { id: 'energy', Icon: Zap },
] as const

interface FilterProps extends StyleProps {
  vehicleTypes: Set<VehicleType>
  onVehicleTypeToggle: (value: VehicleType) => void
  roadCategories: Set<string>
  onRoadCategoryToggle: (value: string) => void
  onReset: () => void
}

interface Props extends FilterProps {
  activeLayers: Set<LayerType>
  onToggle: (layer: LayerType) => void
  compact: boolean
  statistics: boolean
  onStatistics: () => void
}

export function LayerControls({ activeLayers, onToggle, compact, statistics, onStatistics, ...filters }: Props) {
  const { layers: t } = useText()
  return (
    <nav className="layers glass" aria-label={t.title}>
      {layers.map(({ id, Icon }) => (
        <button key={id} onClick={() => onToggle(id)} aria-pressed={activeLayers.has(id)}>
          <Icon size={19} strokeWidth={2} /><span>{t[id]}</span>
        </button>
      ))}
      <button className="stat-layer" onClick={onStatistics} aria-pressed={statistics} aria-label={t.statistics}>
        <ChartNoAxesColumn size={19}/><span>{t.statistics}</span>
      </button>
      {!compact && <><span className="layer-divider" /><FilterMenu {...filters}/></>}
    </nav>
  )
}

export function FilterMenu({ vehicleTypes, onVehicleTypeToggle, roadCategories, onRoadCategoryToggle,
  onReset, value, onChange, inHeader = false }: FilterProps & { inHeader?: boolean }) {
  const { layers: t, vehicleTypes: vehicleNames, roadCategories: roadNames, shipTypes } = useText()
  const [open, setOpen] = useState(false)
  const filtered = vehicleTypes.size !== VEHICLE_TYPES.length || roadCategories.size !== ROAD_CATEGORIES.length
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger className={inHeader ? 'settings-trigger style-launch glass' : 'settings-trigger'} aria-label={inHeader ? t.typeAndFilters : t.settings} title={t.settings}>
        {inHeader ? <Layers size={19}/> : <SlidersHorizontal size={19} />}
        <span>{inHeader ? t.mapType : t.filters}</span>
        {filtered && <i />}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side={inHeader ? 'bottom' : 'top'} align="end" sideOffset={12} collisionPadding={12} className="popover-position">
          <Popover.Popup className="filter-menu glass">
            <div className="menu-head">
              <Popover.Title>{t.settings}</Popover.Title>
              {inHeader && <LanguageLink variant="menu" className="text-action"/>}
              <Popover.Close className="icon-btn" aria-label={t.close}><X size={18}/></Popover.Close>
            </div>
            <Popover.Description className="subtle">
              {t.hint}
            </Popover.Description>
            <MapStyleToggle value={value} onChange={onChange} />
            <div className="legend">
              <h3>{t.transportHeading}</h3>
              {VEHICLE_TYPES.map(({ type, color, network }) =>
                <Filter key={type} color={color} label={network ? t.network(vehicleNames[type]) : vehicleNames[type]} active={vehicleTypes.has(type)} onClick={() => onVehicleTypeToggle(type)} />)}
              <h3>{t.roadtraffic}</h3>
              {ROAD_CATEGORIES.map(({ category, color }) =>
                <Filter key={category} color={color} label={roadNames[category]} active={roadCategories.has(category)} onClick={() => onRoadCategoryToggle(category)} />)}
              <h3>{t.ships}</h3>
              {SHIP_TYPES.map(({ type, color }) => <span key={type}><i style={{ background: color }}/>{shipTypes[type]}</span>)}
              <h3>{t.energyAndFlights}</h3>
              <span><i style={{ background: '#4ade80' }}/>{t.windTurbines}</span>
              <span><i style={{ background: '#facc15' }}/>{t.solarCells}</span>
              <span><i style={{ background: '#0055ff' }}/>{t.aircraft}</span>
            </div>
            <button onClick={onReset} className="wide-action">{t.reset}</button>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}

function Filter({ label, color, active, onClick }: { label: string; color: string; active: boolean; onClick: () => void }) {
  return (
    <button aria-pressed={active} onClick={onClick}>
      <i style={active ? { background: color } : { borderColor: color }} />{label}
    </button>
  )
}
