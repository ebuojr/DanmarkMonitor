import { cacheFeed } from '@/lib/api/feed-cache'
import { MOVEMENTS, TABLES, type AreaSeries, type StatData, type StatTable } from '@/lib/types/statistics'
import municipalities from '@/lib/data/municipalities.json'

const API = 'https://api.statbank.dk/v1/'
const queries: Record<StatTable, { periods: number; perYear: number; filters: Record<string, string[]> }> = {
  FOLK1AM: { periods: 37, perYear: 12, filters: { KØN: ['TOT'], ALDER: ['IALT'] } },
  AUP01: { periods: 25, perYear: 12, filters: { ALDER: ['TOT'], KØN: ['TOT'] } },
  INDKP101: { periods: 7, perYear: 1, filters: { ENHED: ['116'], KOEN: ['MOK'], INDKOMSTTYPE: ['100'] } },
  BEV22: { periods: 16, perYear: 4, filters: { BEVÆGELSE: ['B02', 'B03', 'B05'], KØN: ['M', 'K'] } },
  BIL54: { periods: 25, perYear: 12, filters: { BILTYPE: ['4000101002'], BRUG: ['1000'], DRIV: ['20200', '20225'] } },
  AREALDK2: { periods: 4, perYear: 1, filters: { ARE1: ['E', 'F1', 'F2'], ENHED: ['8140'] } },
  VANDIND: { periods: 7, perYear: 1, filters: { VANDTYP: ['GVAND'], INDKAT: ['100'] } },
  TEMA9007: { periods: 36, perYear: 1, filters: { ENHED: ['438'] } },
}

type Category = { category: { index: Record<string, number> } }
interface Dataset {
  updated: string
  dimension: { id: string[]; size: number[] } & Record<string, Category>
  value: (number | null)[]
}

function periodNumber(id: string, frequency: number) {
  const pattern = frequency === 12 ? /^(\d{4})M(0[1-9]|1[0-2])$/ : frequency === 4 ? /^(\d{4})K([1-4])$/ : /^(\d{4})$/
  const parts = pattern.exec(id)
  if (!parts) throw Error('Invalid period ' + id)
  return Number(parts[1]) * frequency + Number(parts[2] ?? 1)
}

export function recentPeriods(table: StatTable, ids: string[]) {
  const { periods, perYear } = queries[table]
  // Keep the 1990 emissions baseline as new years arrive. Land cover is
  // surveyed at irregular intervals, so never invent intervening years.
  const ordered = table === 'TEMA9007' ? ids.filter(id => id >= '1990').sort() : ids.slice().sort().slice(-periods)
  const indices = ordered.map(id => periodNumber(id, perYear))
  if (ordered.length < periods || new Set(indices).size !== indices.length ||
    (table !== 'AREALDK2' && indices.some((n, i) => i > 0 && n !== indices[i - 1] + 1))) {
    throw Error('Incomplete period history for ' + table)
  }
  return ordered
}

// JSON-stat v1 uses row-major storage. Resolve every coordinate by its code,
// including time and gender, regardless of sorting or dimension order.
function reader(ds: Dataset, table: StatTable, periods: string[]) {
  const dim = ds.dimension
  const domains: Record<string, string[]> = { ...queries[table].filters, ContentsCode: [table], Tid: periods }
  if (!Array.isArray(ds.value) || !Number.isFinite(Date.parse(ds.updated)) ||
    dim.id.length !== dim.size.length || dim.size.reduce((a, b) => a * b, 1) !== ds.value.length ||
    dim.id.includes('OMRÅDE') !== (table !== 'TEMA9007') || !Object.keys(domains).every(k => dim.id.includes(k))) {
    throw Error('Unexpected StatBank dataset')
  }
  const axes = dim.id.map((id, i) => {
    const index = dim[id].category.index
    const size = dim.size[i]
    const positions = Object.values(index)
    if (positions.length !== size || new Set(positions).size !== size ||
      positions.some(p => !Number.isInteger(p) || p < 0 || p >= size) ||
      (id !== 'OMRÅDE' && (domains[id]?.length !== size || domains[id].some(k => !Object.hasOwn(index, k))))) {
      throw Error('Unexpected StatBank dimension ' + id)
    }
    return { id, size, index }
  })
  return (area: string, period: string, categories: Record<string, string> = {}) => {
    let pos = 0
    for (const { id, size, index } of axes) {
      const key = id === 'OMRÅDE' ? area : id === 'Tid' ? period : categories[id] ?? domains[id][0]
      if (!key || !Object.hasOwn(index, key)) throw Error('Missing category ' + key)
      pos = pos * size + index[key]
    }
    const value = ds.value[pos]
    if (value !== null && (!Number.isFinite(value) || value < 0 || ((table === 'AUP01' || table === 'AREALDK2') && value > 100))) {
      throw Error('Invalid value for ' + table)
    }
    return value
  }
}

// A confidential or absent observation cannot be interpreted as a zero.
function sum(values: (number | null)[]) {
  return values.reduce<number | null>((acc, v) => acc === null || v === null ? null : acc + v, 0)
}
const areaCodes = municipalities.map(m => m.code)
export function normalizeStatistics(table: StatTable, periods: string[], ds: Dataset): StatData {
  const read = reader(ds, table, periods)
  const result: StatData = { table, updatedAt: ds.updated, periods, series: {} }
  if (table === 'TEMA9007') {
    result.series.emissions = { '000': periods.map(period => read('000', period)) }
  } else if (table === 'AREALDK2') {
    const forest: AreaSeries = {}, nature: AreaSeries = {}
    for (const code of ['000', ...areaCodes]) {
      // 93 is the official total including non-cadastral areas, 95 excludes them.
      const area = code === '000' ? '93' : code
      forest[code] = periods.map(t => read(area, t, { ARE1: 'E' }))
      nature[code] = periods.map(t => {
        const total = sum([read(area, t, { ARE1: 'F1' }), read(area, t, { ARE1: 'F2' })])
        return total === null ? null : Math.round(total * 10) / 10
      })
    }
    result.series = { forest, nature }
  } else if (table === 'BIL54') {
    const electric: AreaSeries = {}
    for (const area of ['000', ...areaCodes]) {
      electric[area] = periods.map(t => {
        const all = read(area, t, { DRIV: '20200' })
        const ev = read(area, t, { DRIV: '20225' })
        return all && ev !== null && ev <= all ? Math.round(ev / all * 1000) / 10 : null
      })
    }
    result.series.electric = electric
  } else if (table === 'BEV22') {
    // This table has no national total. It covers the 98 municipalities
    // and Christiansø (411), which lies outside municipal boundaries.
    const areas = [...areaCodes, '411']
    if (Object.keys(ds.dimension.OMRÅDE.category.index).length !== areas.length) throw Error('Unexpected BEV22 geography')
    result.periods = periods.slice(3)
    MOVEMENTS.forEach((metric, i) => {
      const movement = queries.BEV22.filters.BEVÆGELSE[i]
      const series: AreaSeries = {}
      for (const area of areas) {
        const quarterly = periods.map(t => sum(['M', 'K'].map(sex => read(area, t, { BEVÆGELSE: movement, KØN: sex }))))
        series[area] = result.periods.map((_, j) => sum(quarterly.slice(j, j + 4)))
      }
      series['000'] = result.periods.map((_, j) => sum(areas.map(code => series[code][j])))
      delete series['411']
      result.series[metric] = series
    })
  } else {
    const metric = table === 'FOLK1AM' ? 'population' : table === 'AUP01' ? 'unemployment'
      : table === 'VANDIND' ? 'groundwater' : 'income'
    const values: AreaSeries = {}
    const growth: AreaSeries = {}
    for (const area of ['000', ...areaCodes]) {
      const row = periods.map(t => read(area, t))
      values[area] = row
      if (metric === 'population') {
        growth[area] = row.map((v, i) => {
          const base = row[i - 12]
          return v !== null && base ? Math.round((v - base) * 10000 / base) / 100 : null
        })
      }
    }
    result.series[metric] = values
    if (metric === 'population') result.series.growth = growth
  }
  return result
}

async function loadTable(table: StatTable) {
  const metadata = await fetch(API + 'tableinfo/' + table + '?lang=da', {
    cache: 'no-store', signal: AbortSignal.timeout(8000),
  })
  if (!metadata.ok) throw Error('StatBank metadata HTTP ' + metadata.status)
  const { variables, active } = await metadata.json()
  const time = variables?.find((v: { time: boolean }) => v.time)
  if (!active || !time?.values) throw Error('Unavailable table ' + table)
  const periods = recentPeriods(table, time.values.map((t: { id: string }) => t.id))
  const geography = table === 'TEMA9007' ? {} : { OMRÅDE: ['*'] }
  const selection = { ...geography, ...queries[table].filters, Tid: periods }
  const response = await fetch(API + 'data', {
    method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(18000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      table, lang: 'da', format: 'JSONSTAT',
      variables: Object.entries(selection).map(([code, values]) => ({ code, values })),
    }),
  })
  if (!response.ok) throw Error('StatBank data HTTP ' + response.status)
  return normalizeStatistics(table, periods, (await response.json()).dataset)
}

// Each table has its own cache and failure boundary. A slow release must
// never block the other maps, and changing the map date makes no requests.
const feeds = new Map(TABLES.map(table => [table, cacheFeed(3600, () => loadTable(table))]))
export function fetchStatistics(table: StatTable) {
  return feeds.get(table)!()
}
