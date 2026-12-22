'use client'

import { TrendingUp, TrendingDown, Minus } from 'lucide-react'
import { dateLabel, formatNumber, timeLabel } from '@/lib/display'
import { useStocks } from '@/lib/hooks/useStocks'
import { WidgetSkeleton, WidgetError } from '@/components/ui/widget-state'

export function StocksWidget() {
  const { data, isLoading, error } = useStocks()
  const stocks = data?.data?.stocks ?? []

  if (isLoading) {
    return (
      <div className="px-3 py-2">
        <WidgetSkeleton lines={4} />
      </div>
    )
  }

  if (error || !data?.data) {
    return (
      <div className="px-3 py-3">
        <WidgetError label="Aktier utilgængelige" />
      </div>
    )
  }

  if (!stocks.length) {
    return (
      <div className="px-3 py-3 text-xs text-muted-foreground">Ingen data tilgængelig</div>
    )
  }

  return (
    <div className="divide-y divide-border/60">
      <p className="subtle pb-3">Seneste kurs og ændring siden forrige lukning. Kurser kan være forsinkede.</p>
      {data.data.partial && <p className="attention">Nogle kurser mangler.</p>}
      {stocks.map((s) => {
        const up = s.changePercent > 0
        const down = s.changePercent < 0
        const pct = formatNumber(s.changePercent, 2)
        const sign = up ? '+' : ''

        return (
          <div key={s.symbol} className="flex items-center justify-between py-3 gap-2">
            <div className="min-w-0">
              <div className="text-sm font-semibold text-foreground truncate">{s.name}</div>
              <div className="source">{dateLabel(s.asOf)} {timeLabel(s.asOf)}</div>
            </div>
            <div className="shrink-0 text-right">
              <div className="text-xs font-mono font-semibold text-foreground">
                {formatNumber(s.price, 2)} {s.symbol === '^OMXC25' ? 'point' : s.currency}
              </div>
              <div
                className={`flex items-center justify-end gap-0.5 text-[10px] font-medium ${
                  up ? 'positive' : down ? 'negative' : 'text-muted-foreground'
                }`}
              >
                {up ? <TrendingUp size={9} /> : down ? <TrendingDown size={9} /> : <Minus size={9} />}
                {sign}{pct}%
              </div>
            </div>
          </div>
        )
      })}
      <p className="source pt-3">Yahoo Finance · Dansk tid</p>
    </div>
  )
}
