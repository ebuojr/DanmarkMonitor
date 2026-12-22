'use client'

import { useState } from 'react'
import { CloudSun, Zap, TrainFront, CarFront, Plane, SlidersHorizontal, Ship, ChartNoAxesColumn, Layers, X } from 'lucide-react'
import { Popover } from '@base-ui/react/popover'
import { SHIP_TYPES } from '@/lib/ships'
import { VEHICLE_TYPES, ROAD_CATEGORIES } from '@/lib/map/palette'
import type { VehicleType } from '@/lib/types/transport'
import type { LayerType } from './DenmarkMap'
import { MapStyleToggle, type StyleProps } from './MapStyleToggle'

const layers = [
  { id: 'weather', label: 'Vejr', Icon: CloudSun },
  { id: 'transport', label: 'Tog & bus', Icon: TrainFront },
  { id: 'roadtraffic', label: 'Veje', Icon: CarFront },
  { id: 'flights', label: 'Fly', Icon: Plane },
  { id: 'ships', label: 'Skibe', Icon: Ship },
  { id: 'energy', label: 'Energi', Icon: Zap },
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
  return (
    <nav className="layers glass" aria-label="Kortlag">
      {layers.map(({ id, label, Icon }) => (
        <button key={id} onClick={() => onToggle(id)} aria-pressed={activeLayers.has(id)}>
          <Icon size={19} strokeWidth={2} /><span>{label}</span>
        </button>
      ))}
      <button className="stat-layer" onClick={onStatistics} aria-pressed={statistics} aria-label="Statistik">
        <ChartNoAxesColumn size={19}/><span>Statistik</span>
      </button>
      {!compact && <><span className="layer-divider" /><FilterMenu {...filters}/></>}
    </nav>
  )
}

export function FilterMenu({ vehicleTypes, onVehicleTypeToggle, roadCategories, onRoadCategoryToggle,
  onReset, value, onChange, inHeader = false }: FilterProps & { inHeader?: boolean }) {
  const [open, setOpen] = useState(false)
  const filtered = vehicleTypes.size !== VEHICLE_TYPES.length || roadCategories.size !== ROAD_CATEGORIES.length
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger className={inHeader ? 'settings-trigger style-launch glass' : 'settings-trigger'} aria-label={inHeader ? 'Korttype og filtre' : 'Kortindstillinger'} title="Kortindstillinger">
        {inHeader ? <Layers size={19}/> : <SlidersHorizontal size={19} />}
        <span>{inHeader ? 'Korttype' : 'Filtre'}</span>
        {filtered && <i />}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side={inHeader ? 'bottom' : 'top'} align="end" sideOffset={12} collisionPadding={12} className="popover-position">
          <Popover.Popup className="filter-menu glass">
            <div className="menu-head">
              <Popover.Title>Kortindstillinger</Popover.Title>
              <Popover.Close className="icon-btn" aria-label="Luk indstillinger"><X size={18}/></Popover.Close>
            </div>
            <Popover.Description className="subtle">
              Vælg korttype, og tilpas hvilke punkter du ser på de aktive lag.
            </Popover.Description>
            <MapStyleToggle value={value} onChange={onChange} />
            <div className="legend">
              <h3>Tog &amp; bus</h3>
              {VEHICLE_TYPES.map(({ type, color, label, note }) =>
                <Filter key={type} color={color} label={note ? label + ' · net' : label} active={vehicleTypes.has(type)} onClick={() => onVehicleTypeToggle(type)} />)}
              <h3>Veje</h3>
              {ROAD_CATEGORIES.map(({ category, color, label }) =>
                <Filter key={category} color={color} label={label} active={roadCategories.has(category)} onClick={() => onRoadCategoryToggle(category)} />)}
              <h3>Skibe</h3>
              {SHIP_TYPES.map(({ type, color, label }) => <span key={type}><i style={{ background: color }}/>{label}</span>)}
              <h3>Energi og fly</h3>
              <span><i style={{ background: '#4ade80' }}/>Vindmøller</span>
              <span><i style={{ background: '#facc15' }}/>Solceller</span>
              <span><i style={{ background: '#0055ff' }}/>Fly</span>
            </div>
            <button onClick={onReset} className="wide-action">Nulstil kortlag og filtre</button>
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
