import areas from '@/lib/data/municipalities.json'
import { formatNumber } from '@/lib/display'
import { ENVIRONMENT, type Statistic, type StatSelection, type StatTable } from '@/lib/types/statistics'

export const municipalities = areas
export const country = '000'
export const national: StatSelection = { code: country, metric: 'population' }
export const areaName = (code: string) => municipalities.find(area => area.code === code)?.name ?? 'Hele landet'

interface Definition {
  label: string
  keywords: string
  table: StatTable
  explanation: string
  cuts: number[]
  unit: string
  decimals: number
  year: number
}
export const metrics: Record<Statistic, Definition> = {
  population: {
    label: 'Indbyggere', keywords: 'befolkning folketal befolkningstal population',
    table: 'FOLK1AM', explanation: 'Antal personer med bopæl i området den første dag i måneden.',
    cuts: [30000, 40000, 55000, 75000], unit: '', decimals: 0, year: 12,
  },
  growth: {
    label: 'Befolkningsvækst', keywords: 'vækst tilvækst udvikling ændring growth',
    table: 'FOLK1AM', explanation: 'Ændring i indbyggertallet i procent i forhold til samme dato året før.',
    cuts: [-1, -0.25, 0.25, 1], unit: ' %', decimals: 2, year: 12,
  },
  unemployment: {
    label: 'Ledighed', keywords: 'ledige arbejdsløshed arbejdsstyrke job unemployment',
    table: 'AUP01', explanation: 'Fuldtidsledige i procent af arbejdsstyrken. Foreløbige månedstal, uden sæsonkorrektion.',
    cuts: [2.1, 2.4, 2.7, 3], unit: ' %', decimals: 1, year: 12,
  },
  income: {
    label: 'Disponibel indkomst', keywords: 'indtægt økonomi penge kroner kr income',
    table: 'INDKP101', explanation: 'Gennemsnitlig disponibel årsindkomst pr. person på 15 år og derover, i løbende priser.',
    cuts: [265000, 280000, 295000, 320000], unit: ' kr.', decimals: 0, year: 1,
  },
  births: {
    label: 'Levendefødte', keywords: 'fødte fødsler fødsel børn nyfødte births',
    table: 'BEV22', explanation: 'Levendefødte i fire kvartaler i alt. Beregnet ud fra foreløbige kvartalstal.',
    cuts: [250, 350, 500, 700], unit: '', decimals: 0, year: 4,
  },
  deaths: {
    label: 'Døde', keywords: 'dødsfald dødelighed deaths',
    table: 'BEV22', explanation: 'Dødsfald i fire kvartaler i alt. Beregnet ud fra foreløbige kvartalstal.',
    cuts: [325, 475, 575, 825], unit: '', decimals: 0, year: 4,
  },
  moves: {
    label: 'Tilflytninger', keywords: 'flytninger tilflyttere tilflyttede flytter flyttet moves',
    table: 'BEV22', explanation: 'Flytninger til området fra en anden dansk kommune, samlet over fire kvartaler. Foreløbige tal.',
    cuts: [1600, 2100, 2750, 4100], unit: '', decimals: 0, year: 4,
  },
  forest: {
    label: 'Skovareal', keywords: 'skov skove træer skovdække areal natur miljø klima forest',
    table: 'AREALDK2', explanation: 'Skov i procent af det samlede areal. Landstallet omfatter også ikke-matrikuleret areal. Kun kortlagte år vises.',
    cuts: [8, 11, 14, 19], unit: ' %', decimals: 1, year: 1,
  },
  nature: {
    label: 'Lysåben natur', keywords: 'natur miljø klima enge hede vådområder moser klitter biodiversity',
    table: 'AREALDK2', explanation: 'Andel af arealet med tør og våd lysåben natur, fx heder og enge. Summen af F1 og F2 kan være påvirket af afrunding. Kun kortlagte år vises.',
    cuts: [5, 6, 8, 11], unit: ' %', decimals: 1, year: 1,
  },
  electric: {
    label: 'Andel elbiler', keywords: 'elbiler elbil biler el personbiler transport klima miljø ev electric',
    table: 'BIL54', explanation: 'Eldrevne personbiler i procent af alle personbiler i husholdninger og erhverv ved månedens udgang. Pluginhybrider tæller ikke som elbiler.',
    cuts: [20, 23, 26, 30], unit: ' %', decimals: 1, year: 12,
  },
  groundwater: {
    label: 'Grundvand', keywords: 'vand indvinding vandværk miljø klima grundvand drikkevand water',
    table: 'VANDIND', explanation: 'Grundvand indvundet af almene vandværker i området, i millioner kubikmeter. De to seneste år er foreløbige. Grå kommuner mangler tal.',
    cuts: [1.8, 2.6, 3.6, 6], unit: ' mio. m³', decimals: 1, year: 1,
  },
}
export const metricIds = Object.keys(metrics) as Statistic[]
export const isEnvironment = (metric: Statistic) => ENVIRONMENT.some(item => item === metric)
export function isEmissionsQuery(text: string) {
  const phrase = normalize(text.replaceAll('₂', '2')).replace(/ (i )?danmark$/, '')
  return /^(co2e?( ?udledning(er)?)?|udledning(er)?( af (co2e?|drivhusgasser))?|drivhusgas(ser|udledning(er)?)?|emission(s|er)?|tema9007|klima( og miljoe)?)$/.test(phrase)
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

export function statNumber(metric: Statistic, value: number | null | undefined) {
  if (value == null) return '–'
  const { unit, decimals } = metrics[metric]
  return (value > 0 && metric === 'growth' ? '+' : '') + formatNumber(value, decimals) + unit
}

const months = ['jan.', 'feb.', 'mar.', 'apr.', 'maj', 'jun.', 'jul.', 'aug.', 'sep.', 'okt.', 'nov.', 'dec.']
export function periodLabel(metric: Statistic, period: string, short = false) {
  const year = Number(period.slice(0, 4))
  const n = Number(period.slice(5))
  if (period[4] === 'K') {
    if (short) return 'K' + n + ' ' + year
    const start = (n % 4) * 3
    return months[start] + ' ' + (n === 4 ? year : year - 1) + ' – ' + months[n * 3 - 1] + ' ' + year
  }
  if (period[4] === 'M') {
    const prefix = !short && (metric === 'population' || metric === 'growth') ? '1. ' : ''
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
  const { label, keywords, table } = metrics[metric]
  return { metric, text: normalize([label, keywords, table].join(' ')) }
})

// The global search and the panel accept a name, code, indicator or a pair
// in either order (for example "ledighed Kolding" and "530 indkomst").
export function statisticResults(input: string, current: Statistic = 'population', limit = 8): StatSelection[] {
  const q = normalize(input)
  if (!q) return []
  if (['miljoe', 'miljo', 'klima', 'klima og miljoe', 'environment', 'climate'].includes(q)) {
    return ENVIRONMENT.slice(0, limit).map(metric => ({ code: country, metric }))
  }
  if (['danmark', 'statistik', 'danmarks statistik', 'danmark statistik', 'statistics denmark', 'danmark i tal',
    'kommuner', 'statbank', 'dst', 'noegletal', 'tal'].includes(q)) {
    return metricIds.slice(0, limit).map(metric => ({ code: country, metric }))
  }
  const terms = q.split(' ').filter(t => t !== 'kommune' && t !== 'kommuner')
  if (!terms.length) return []
  const hits: { result: StatSelection; score: number }[] = []
  for (const { metric, text } of searchMetrics) {
    if (terms.every(term => text.includes(term))) {
      hits.push({ result: { code: country, metric }, score: text.startsWith(q) ? 5 : 2 })
    }
  }
  const query = ' ' + terms.join(' ') + ' '
  for (const area of searchAreas) {
    // Consume a complete name before trying partial matches. "Skov" in
    // "skov Gribskov" is an indicator even though it also ends the name.
    const alias = area.aliases.find(label => query.includes(' ' + label + ' '))
    const other = alias ? query.replace(' ' + alias + ' ', ' ').trim().split(' ').filter(Boolean)
      : terms.filter(term => !area.text.includes(term))
    if (other.length === terms.length) continue
    const matches = other.length ? searchMetrics.filter(m => other.every(t => m.text.includes(t))) : [{ metric: current }]
    for (const { metric } of matches) {
      const keywords = normalize(metrics[metric].keywords).split(' ')
      const bonus = other.length && other.every(t => keywords.includes(t)) ? 1 : 0
      hits.push({ result: { metric, code: area.code }, score: (alias ? 6 : area.exact.startsWith(q) ? 4 : 1) + bonus })
    }
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, limit).map(hit => hit.result)
}
