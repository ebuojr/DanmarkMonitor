export const TABLES = ['FOLK1AM', 'AUP01', 'INDKP101', 'BEV22', 'BIL54', 'AREALDK2', 'VANDIND', 'TEMA9007'] as const
export type StatTable = typeof TABLES[number]
export const MOVEMENTS = ['births', 'deaths', 'moves'] as const
export type Movement = typeof MOVEMENTS[number]
export const ENVIRONMENT = ['forest', 'nature', 'electric', 'groundwater'] as const
export type Environment = typeof ENVIRONMENT[number]
export type Statistic = 'population' | 'growth' | 'unemployment' | 'income' | Movement | Environment
export type AreaSeries = Record<string, (number | null)[]>
export interface StatData {
  table: StatTable
  /** Publication instant supplied by Statistics Denmark (not the time fetched). */
  updatedAt: string
  periods: string[]
  series: Partial<Record<Statistic | 'emissions', AreaSeries>>
}

export interface StatSelection {
  metric: Statistic
  code: string
  /** Undefined always follows the latest publication. */
  period?: string
}
