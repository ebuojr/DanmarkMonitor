'use client'

import { useId, useMemo, useRef, useState } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { Train, Plane, Wind, AlertTriangle, MapPin, Newspaper, Search, Ship, X, ChartNoAxesColumn } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useDanishSource, useText } from '@/components/LocaleProvider'
import { useSearchIndex, type SearchGroup, type SearchResult } from './useSearchIndex'

const GROUP_ICON: Record<SearchGroup, React.ComponentType<{ size?: number; className?: string }>> = {
  cities: MapPin,
  statistics: ChartNoAxesColumn,
  transport: Train,
  flights: Plane,
  ships: Ship,
  energy: Wind,
  roadtraffic: AlertTriangle,
  airports: MapPin,
  news: Newspaper,
}

const GROUP_ORDER: SearchGroup[] = ['cities', 'statistics', 'transport', 'flights', 'ships', 'energy', 'roadtraffic', 'airports', 'news']
// Headlines and road descriptions are only written in Danish.
const DANISH_GROUPS: SearchGroup[] = ['roadtraffic', 'news']

interface Props {
  onClose: () => void
  onSelect: (result: SearchResult) => void
}

export function SearchModal({ onClose, onSelect }: Props) {
  const { search: t, inDanish } = useText()
  const danish = useDanishSource()
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const resultsId = useId()
  const groups = useSearchIndex(query)

  const flat = useMemo(
    () => GROUP_ORDER.flatMap((g) => groups[g]),
    [groups]
  )

  const highlighted = Math.min(activeIndex, flat.length - 1)

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Escape') {
      e.preventDefault()
      onClose()
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (flat.length) setActiveIndex((highlighted + 1) % flat.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (flat.length) setActiveIndex((highlighted - 1 + flat.length) % flat.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const result = flat[highlighted]
      if (result) onSelect(result)
    }
  }

  return (
    <Dialog.Root open onOpenChange={open => { if (!open) onClose() }}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/30" />
        <Dialog.Popup initialFocus={inputRef} className="search-panel glass">
        <Dialog.Title className="sr-only">{t.title}</Dialog.Title>
        <div className="flex items-center gap-2 border-b border-border px-3.5 py-1.5">
          <Search size={18} className="text-muted-foreground shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => { setQuery(e.target.value); setActiveIndex(0) }}
            onKeyDown={handleKeyDown}
            role="combobox"
            autoComplete="off"
            aria-autocomplete="list"
            aria-expanded="true"
            aria-controls={resultsId}
            aria-activedescendant={highlighted >= 0 ? `${resultsId}-${highlighted}` : undefined}
            aria-label={t.label}
            placeholder={t.placeholder}
            className="w-full min-h-12 bg-transparent text-base outline-none placeholder:text-muted-foreground/70"
          />
          <Dialog.Close className="icon-btn" aria-label={t.close}><X size={18}/></Dialog.Close>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto">
          {flat.length === 0 && (
            <p role="status" className="px-3 py-6 text-center text-sm text-muted-foreground">{t.none}</p>
          )}
          <div className="p-1.5 pb-2" role="listbox" aria-label={t.results} id={resultsId}>
            {flat.map((result, idx) => {
              const showHeader = idx === 0 || flat[idx - 1].group !== result.group
              const Icon = GROUP_ICON[result.group]
              const active = idx === highlighted
              return (
                <div key={`${result.group}-${result.id}`} role="presentation">
                  {showHeader && (
                    <p aria-hidden="true" className="px-2.5 pt-2 pb-1 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                      {t.groups[result.group]}{danish && DANISH_GROUPS.includes(result.group) && ' · ' + inDanish}
                    </p>
                  )}
                  <button
                    id={`${resultsId}-${idx}`}
                    role="option"
                    aria-selected={active}
                    tabIndex={-1}
                    ref={active ? (el) => el?.scrollIntoView({ block: 'nearest' }) : undefined}
                    onClick={() => onSelect(result)}
                    onMouseMove={() => setActiveIndex(idx)}
                    className={cn(
                      'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors',
                      active ? 'bg-muted' : 'hover:bg-muted/60'
                    )}
                  >
                    <Icon size={14} className="text-muted-foreground shrink-0" />
                    <span className="sr-only">{t.groups[result.group]} · </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-foreground" lang={result.lang}>{result.primary}</p>
                      {result.secondary && (
                        <p className="truncate text-xs text-muted-foreground" lang={result.secondaryLang}>{result.secondary}</p>
                      )}
                    </div>
                  </button>
                </div>
              )
            })}
          </div>
        </div>

        <div className="hidden sm:flex shrink-0 items-center gap-3 border-t border-border px-3.5 py-1.5 text-[10px] text-muted-foreground">
          <span><kbd className="rounded border border-border px-1 py-0.5">↑↓</kbd> {t.navigate}</span>
          <span><kbd className="rounded border border-border px-1 py-0.5">Enter</kbd> {t.choose}</span>
          <span><kbd className="rounded border border-border px-1 py-0.5">Esc</kbd> {t.dismiss}</span>
        </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
