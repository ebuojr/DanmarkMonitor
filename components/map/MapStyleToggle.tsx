import { Sun, Moon, Globe } from 'lucide-react'
import { useText } from '@/components/LocaleProvider'
import type { MapStyle } from './DenmarkMap'

const styles = [
  { id: 'light', Icon: Sun },
  { id: 'dark', Icon: Moon },
  { id: 'satellite', Icon: Globe },
] as const

export interface StyleProps {
  value: MapStyle
  onChange: (style: MapStyle) => void
}

export function MapStyleToggle({ value, onChange }: StyleProps) {
  const { map: t, layers } = useText()
  return (
    <div className="segments" role="group" aria-label={layers.mapType}>
      {styles.map(({ id, Icon }) => (
        <button key={id} onClick={() => onChange(id)} aria-pressed={value === id}>
          <Icon size={16} />{t[id]}
        </button>
      ))}
    </div>
  )
}
