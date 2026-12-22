import { Sun, Moon, Globe } from 'lucide-react'
import type { MapStyle } from './DenmarkMap'

const styles = [
  { id: 'light', label: 'Lys', Icon: Sun },
  { id: 'dark', label: 'Mørk', Icon: Moon },
  { id: 'satellite', label: 'Satellit', Icon: Globe },
] as const

export interface StyleProps {
  value: MapStyle
  onChange: (style: MapStyle) => void
}

export function MapStyleToggle({ value, onChange }: StyleProps) {
  return (
    <div className="segments" role="group" aria-label="Korttype">
      {styles.map(({ id, label, Icon }) => (
        <button key={id} onClick={() => onChange(id)} aria-pressed={value === id}>
          <Icon size={16} />{label}
        </button>
      ))}
    </div>
  )
}
