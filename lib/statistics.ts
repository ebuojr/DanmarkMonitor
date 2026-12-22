import areas from '@/lib/data/municipalities.json'
import { formatNumber } from '@/lib/display'
import { dictionaries, type Locale } from '@/lib/i18n/locale'
import { placeName } from '@/lib/i18n/source'
import { ENVIRONMENT, type Statistic, type StatSelection, type StatTable } from '@/lib/types/statistics'

export const municipalities = areas
export const country = '000'
export const national: StatSelection = { code: country, metric: 'population' }
export function areaName(code: string, locale: Locale = 'da') {
  const area = municipalities.find(area => area.code === code)
  return area ? placeName(area.name, locale) : dictionaries[locale].statistics.country
}

// The label, unit and explanation of each metric are in the dictionaries.
interface Definition {
  /** Search words in Danish and English. */
  keywords: string
  english: string
  table: StatTable
  cuts: number[]
  decimals: number
  year: number
}
export const metrics: Record<Statistic, Definition> = {
  population: {
    keywords: 'befolkning folketal befolkningstal population', english: 'people inhabitants residents',
    table: 'FOLK1AM', cuts: [30000, 40000, 55000, 75000], decimals: 0, year: 12,
  },
  growth: {
    keywords: 'vækst tilvækst udvikling ændring growth', english: 'increase change',
    table: 'FOLK1AM', cuts: [-1, -0.25, 0.25, 1], decimals: 2, year: 12,
  },
  unemployment: {
    keywords: 'ledige arbejdsløshed arbejdsstyrke job unemployment', english: 'unemployed jobless jobs labour labor',
    table: 'AUP01', cuts: [2.1, 2.4, 2.7, 3], decimals: 1, year: 12,
  },
  income: {
    keywords: 'indtægt økonomi penge kroner kr income', english: 'earnings wages salary money dkk',
    table: 'INDKP101', cuts: [265000, 280000, 295000, 320000], decimals: 0, year: 1,
  },
  births: {
    keywords: 'fødte fødsler fødsel børn nyfødte births', english: 'born babies newborn',
    table: 'BEV22', cuts: [250, 350, 500, 700], decimals: 0, year: 4,
  },
  deaths: {
    keywords: 'dødsfald dødelighed deaths', english: 'died mortality',
    table: 'BEV22', cuts: [325, 475, 575, 825], decimals: 0, year: 4,
  },
  moves: {
    keywords: 'flytninger tilflyttere tilflyttede flytter flyttet moves', english: 'moving moved relocation newcomers migration',
    table: 'BEV22', cuts: [1600, 2100, 2750, 4100], decimals: 0, year: 4,
  },
  forest: {
    keywords: 'skov skove træer skovdække areal natur miljø klima forest', english: 'forests woods woodland trees area nature environment climate',
    table: 'AREALDK2', cuts: [8, 11, 14, 19], decimals: 1, year: 1,
  },
  nature: {
    keywords: 'natur miljø klima enge hede vådområder moser klitter biodiversity', english: 'heath heaths meadows wetlands bogs dunes environment climate',
    table: 'AREALDK2', cuts: [5, 6, 8, 11], decimals: 1, year: 1,
  },
  electric: {
    keywords: 'elbiler elbil biler el personbiler transport klima miljø ev electric', english: 'cars evs vehicles transport environment climate',
    table: 'BIL54', cuts: [20, 23, 26, 30], decimals: 1, year: 12,
  },
  groundwater: {
    keywords: 'vand indvinding vandværk miljø klima grundvand drikkevand water', english: 'waterworks abstraction drinking environment climate',
    table: 'VANDIND', cuts: [1.8, 2.6, 3.6, 6], decimals: 1, year: 1,
  },
}
export const metricIds = Object.keys(metrics) as Statistic[]
export const isEnvironment = (metric: Statistic) => ENVIRONMENT.some(item => item === metric)
export function isEmissionsQuery(text: string) {
  const phrase = normalize(text.replaceAll('₂', '2')).replace(/ (i )?danmark$| (in )?denmark$/, '')
  return /^(co2e?( ?udledning(er)?)?|udledning(er)?( af (co2e?|drivhusgasser))?|drivhusgas(ser|udledning(er)?)?|emission(s|er)?|tema9007|klima( og miljoe)?)$/.test(phrase) ||
    /^((co2e?|carbon|carbon dioxide|greenhouse gas(es)?) emissions?|emissions? of (co2e?|greenhouse gases)|greenhouse gas(es)?|climate( and environment)?)$/.test(phrase)
}
const sequential = ['#263d72', '#2058b4', '#237bea', '#38b2f3', '#98eadd']
const green = ['#184449', '#12715e', '#1ba578', '#70d799', '#d2f3a5']
const diverging = ['#cb623d', '#f4ad76', '#999eb0', '#48b8dc', '#256be8']
export const missingColor = '#757983'
export function palette(metric: Statistic) {
  if (metric === 'growth') return diverging
  return isEnvironment(metric) && metric !== 'groundwater' ? green : sequential
}
export function statColor(metric: Statistic, value: number | null | undefined) {
  if (value == null) return missingColor
  const i = metrics[metric].cuts.filter(cut => value >= cut).length
  return palette(metric)[i]
}

/** Smallest and largest municipal value in the visible periods. */
export function statDomain(series: Record<string, (number | null)[]> | undefined, first: number, latest: number): [number, number] | null {
  let min = Infinity, max = -Infinity
  for (const { code } of municipalities) {
    for (const value of series?.[code]?.slice(first, latest + 1) ?? []) {
      if (value == null) continue
      min = Math.min(min, value)
      max = Math.max(max, value)
    }
  }
  return min <= max ? [min, max] : null
}
/** Column height from 0 to 1. Every published value stays visible and a missing one lies flat. */
export function statHeight(domain: [number, number] | null, value: number | null | undefined) {
  if (value == null || !domain) return 0
  const [min, max] = domain
  const share = max > min ? Math.min(1, Math.max(0, (value - min) / (max - min))) : 0.5
  return 0.03 + 0.97 * share
}

export function statNumber(metric: Statistic, value: number | null | undefined, locale: Locale = 'da') {
  if (value == null) return '–'
  return (value > 0 && metric === 'growth' ? '+' : '') +
    formatNumber(value, metrics[metric].decimals, locale) + dictionaries[locale].metrics[metric].unit
}

const MONTHS = {
  da: ['jan.', 'feb.', 'mar.', 'apr.', 'maj', 'jun.', 'jul.', 'aug.', 'sep.', 'okt.', 'nov.', 'dec.'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
}
export function periodLabel(metric: Statistic, period: string, short = false, locale: Locale = 'da') {
  const months = MONTHS[locale]
  const year = Number(period.slice(0, 4))
  const n = Number(period.slice(5))
  if (period[4] === 'K') {
    if (short) return (locale === 'en' ? 'Q' : 'K') + n + ' ' + year
    const start = (n % 4) * 3
    return months[start] + ' ' + (n === 4 ? year : year - 1) + ' – ' + months[n * 3 - 1] + ' ' + year
  }
  if (period[4] === 'M') {
    const prefix = !short && (metric === 'population' || metric === 'growth') ? (locale === 'en' ? '1 ' : '1. ') : ''
    return prefix + months[n - 1] + ' ' + year
  }
  return period
}

function normalize(text: string) {
  return text.toLowerCase().replaceAll('å', 'aa').replaceAll('ø', 'oe').replaceAll('æ', 'ae')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
}

const searchAreas = municipalities.map(({ code, name }) => {
  const exact = normalize(name)
  const ascii = exact.replaceAll('aa', 'a').replaceAll('oe', 'o').replaceAll('ae', 'a')
  const aliases = [exact, ascii, code, ...(code === '101' ? ['copenhagen', 'kbh'] : [])]
  return { code, exact, aliases, text: aliases.join(' ') }
})
const searchMetrics = metricIds.map(metric => {
  const { keywords, english, table } = metrics[metric]
  const text = normalize([dictionaries.da.metrics[metric].label, keywords, table].join(' '))
  const other = normalize([dictionaries.en.metrics[metric].label, english].join(' '))
  return {
    metric,
    /** English words must match from their start, so short Danish ones stay precise. */
    has: (term: string) => text.includes(term) || (' ' + other).includes(' ' + term),
    leads: (query: string) => text.startsWith(query) || other.startsWith(query),
    keywords: normalize(keywords + ' ' + english).split(' '),
  }
})

// The global search and the panel accept a name, code, indicator or a pair
// in either order (for example "ledighed Kolding" and "530 indkomst").
export function statisticResults(input: string, current: Statistic = 'population', limit = 8): StatSelection[] {
  const q = normalize(input)
  if (!q) return []
  if (['miljoe', 'miljo', 'klima', 'klima og miljoe', 'environment', 'climate', 'climate and environment'].includes(q)) {
    return ENVIRONMENT.slice(0, limit).map(metric => ({ code: country, metric }))
  }
  if (['danmark', 'statistik', 'danmarks statistik', 'danmark statistik', 'statistics denmark', 'danmark i tal',
    'kommuner', 'statbank', 'dst', 'noegletal', 'tal', 'denmark', 'statistics', 'danish statistics', 'denmark in figures',
    'municipalities', 'key figures', 'figures'].includes(q)) {
    return metricIds.slice(0, limit).map(metric => ({ code: country, metric }))
  }
  const words = q.split(' ').filter(t => !['kommune', 'kommuner', 'municipality', 'municipalities'].includes(t))
  // "unemployment in Kolding". Alone, "in" is the start of a longer word.
  const terms = words.length > 1 ? words.filter(t => !['in', 'of', 'the'].includes(t)) : words
  if (!terms.length) return []
  const hits: { result: StatSelection; score: number }[] = []
  for (const { metric, has, leads } of searchMetrics) {
    if (terms.every(has)) hits.push({ result: { code: country, metric }, score: leads(q) ? 5 : 2 })
  }
  const query = ' ' + terms.join(' ') + ' '
  for (const area of searchAreas) {
    // Consume a complete name before trying partial matches. "Skov" in
    // "skov Gribskov" is an indicator even though it also ends the name.
    const alias = area.aliases.find(label => query.includes(' ' + label + ' '))
    const other = alias ? query.replace(' ' + alias + ' ', ' ').trim().split(' ').filter(Boolean)
      : terms.filter(term => !area.text.includes(term))
    if (other.length === terms.length) continue
    const matches = other.length ? searchMetrics.filter(m => other.every(m.has)) : [{ metric: current, keywords: [] as string[] }]
    for (const { metric, keywords } of matches) {
      const bonus = other.length && other.every(t => keywords.includes(t)) ? 1 : 0
      hits.push({ result: { metric, code: area.code }, score: (alias ? 6 : area.exact.startsWith(q) ? 4 : 1) + bonus })
    }
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, limit).map(hit => hit.result)
}
