import useSWR from 'swr'
import { useMemo } from 'react'
import { metrics, municipalities, statDomain } from '@/lib/statistics'
import type { StatData, StatSelection, StatTable } from '@/lib/types/statistics'
import { fetcher } from './fetcher'

export function useStatTable(table?: StatTable) {
  return useSWR<StatData>(table ? '/api/statistics?table=' + table : null, fetcher, {
    refreshInterval: 3600000, dedupingInterval: 300000, errorRetryInterval: 15000, errorRetryCount: 2,
  })
}

export function useStatistics(selection: StatSelection, active: boolean, focusRequest: number) {
  const { metric, code, period } = selection
  const definition = metrics[metric]
  const { data, error, mutate } = useStatTable(active ? definition.table : undefined)
  const series = data?.series[metric]
  const periods = data?.periods
  const latest = (periods?.length ?? 0) - 1
  const first = Math.max(0, latest - (definition.year === 1 ? 5 : definition.year === 4 ? 8 : 12))
  const requested = period ? periods?.indexOf(period) ?? -1 : -1
  const index = requested >= first ? requested : latest
  const rows = useMemo(() => municipalities.map(({ code, name }) => ({ code, name, value: series?.[code]?.[index] ?? null }))
    .sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity) || a.name.localeCompare(b.name, 'da')), [series, index])
  // Heights keep one scale while the user moves through time.
  const domain = useMemo(() => statDomain(series, first, latest), [series, first, latest])
  const values = series?.[code]
  return {
    selection, focusRequest, definition, data, error, retry: () => void mutate(), series, rows, domain, index, first, latest,
    period: periods?.[index], value: values?.[index], previous: values?.[index - definition.year],
  }
}
export type StatView = ReturnType<typeof useStatistics>
export interface StatControls {
  view: StatView
  select: (next: StatSelection, showMap?: boolean) => void
}
