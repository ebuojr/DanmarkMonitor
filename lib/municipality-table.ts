import type { Locale } from '@/lib/i18n/locale'
import { placeName } from '@/lib/i18n/source'
import { metrics, municipalities, national } from '@/lib/statistics'
import type { StatData } from '@/lib/types/statistics'

/** The figures in the table of municipalities, in the order of its columns. */
export const COLUMNS = ['population', 'growth', 'unemployment', 'income'] as const
export type Column = typeof COLUMNS[number]
export const columnTable = (column: Column) => metrics[column].table

export interface LatestFigures {
  period: string
  /** When Statistics Denmark published the figures. */
  updatedAt: string
  values: Record<string, number | null>
}

/** The newest period only, so that a page can keep a small copy. */
export function latestFigures({ periods, series, updatedAt }: StatData, column: Column): LatestFigures {
  const areas = series[column]
  if (!areas || !periods.length) throw new Error('No figures for ' + column)
  return {
    period: periods[periods.length - 1], updatedAt,
    values: Object.fromEntries(Object.entries(areas).map(([code, values]) => [code, values[periods.length - 1] ?? null])),
  }
}

export type Figures = Record<Column, LatestFigures | null>

/** All 98 municipalities, largest first, or by name when the population is missing. */
export function municipalityRows(figures: Figures, locale: Locale = 'da') {
  const row = (code: string, name: string) => ({
    code, name, values: COLUMNS.map(column => figures[column]?.values[code] ?? null),
  })
  return {
    country: row(national.code, ''),
    rows: municipalities.map(({ code, name }) => row(code, placeName(name, locale)))
      .sort((a, b) => (b.values[0] ?? -1) - (a.values[0] ?? -1) || a.name.localeCompare(b.name, locale)),
  }
}
