import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { registerHooks } from 'node:module'
import test from 'node:test'

registerHooks({
  resolve(specifier, context, next) {
    if (!specifier.startsWith('@/')) return next(specifier, context)
    const json = specifier.endsWith('.json')
    const url = new URL('../' + specifier.slice(2) + (json ? '' : '.ts'), import.meta.url)
    return json ? { url: url.href, shortCircuit: true, importAttributes: { type: 'json' } } : next(url.href, context)
  },
})
const { normalizeStatistics, recentPeriods } = await import('../lib/api/statbank.ts')
const { counterWindow, estimateCount } = await import('../lib/statCounter.ts')
const { municipalities, periodLabel, statisticResults, isEmissionsQuery, statColor, missingColor } = await import('../lib/statistics.ts')
const { GET } = await import('../app/api/statistics/route.ts')
const codes = municipalities.map(m => m.code)

function cube(dimensions, read) {
  const dimension = { id: Object.keys(dimensions), size: Object.values(dimensions).map(a => a.length) }
  let cells = [{}]
  for (const [id, values] of Object.entries(dimensions)) {
    dimension[id] = { category: { index: Object.fromEntries(values.map((k, i) => [k, i])) } }
    cells = cells.flatMap(cell => values.map(v => ({ ...cell, [id]: v })))
  }
  return { updated: '2026-12-10T07:00:00Z', dimension, value: cells.map(read) }
}

test('municipal features have corresponding codes, names, ranges and valid closed rings', async () => {
  const { features } = JSON.parse(await readFile(new URL('../public/maps/kommuner.geojson', import.meta.url)))
  assert.equal(features.length, 98)
  assert.equal(new Set(codes).size, 98)
  assert.ok(!codes.includes('411'))
  for (const [i, f] of features.entries()) {
    const { code, name, bounds: [w, s, e, n] } = municipalities[i]
    assert.equal(String(f.properties.code), code)
    assert.equal(f.properties.name, name)
    assert.ok(7 < w && w < e && e < 16 && 54 < s && s < n && n < 58)
    const polygons = f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : [f.geometry.coordinates]
    assert.ok(polygons.length > 0)
    for (const rings of polygons) for (const ring of rings) {
      assert.ok(ring.length >= 4)
      assert.deepEqual(ring[0], ring.at(-1))
      assert.ok(ring.every(([x, y]) => x >= w && x <= e && y >= s && y <= n))
    }
  }
})

test('fixed API accepts no table names outside the curated list', async t => {
  const requests = t.mock.method(globalThis, 'fetch', () => { throw Error('unexpected upstream') })
  for (const input of ['https://example.com', 'constructor', 'unrelated', '../']) {
    assert.equal((await GET(new Request('https://localhost/api/statistics?table=' + encodeURIComponent(input)))).status, 400)
  }
  assert.equal(requests.mock.callCount(), 0)
})

test('population resolves JSON-stat dimension order, year changes, zero bases and missing observations', () => {
  const periods = Array.from({ length: 13 }, (_, i) => i === 12 ? '2026M01' : '2025M' + String(i + 1).padStart(2, '0'))
  const ds = cube({ Tid: [...periods].reverse(), ContentsCode: ['FOLK1AM'], OMRÅDE: [...codes, '000'], KØN: ['TOT'], ALDER: ['IALT'] },
    cell => cell.OMRÅDE === '101' ? 0 : cell.OMRÅDE === '147' ? null : cell.Tid === '2026M01' ? 105 : 100)
  const { series } = normalizeStatistics('FOLK1AM', periods, ds)
  assert.deepEqual(series.growth['530'].slice(-2), [null, 5])
  assert.equal(series.growth['101'].at(-1), null)
  assert.equal(series.growth['147'].at(-1), null)
  assert.equal(series.population['000'].at(-1), 105)
  ds.value.pop()
  assert.throws(() => normalizeStatistics('FOLK1AM', periods, ds))
})

test('rolling births, deaths and moves include both sexes and Christiansø in national totals only', () => {
  const periods = ['2025K3', '2025K4', '2026K1', '2026K2', '2026K3']
  const ds = cube({ OMRÅDE: [...codes, '411'], BEVÆGELSE: ['B05', 'B03', 'B02'], KØN: ['K', 'M'], Tid: periods, ContentsCode: ['BEV22'] },
    cell => cell.BEVÆGELSE === 'B02' ? (cell.KØN === 'K' ? 1 : 2)
      : cell.BEVÆGELSE === 'B03' ? 0 : cell.OMRÅDE === '411' && cell.Tid === '2025K3' ? null : 10)
  const result = normalizeStatistics('BEV22', periods, ds)
  assert.deepEqual(result.periods, ['2026K2', '2026K3'])
  assert.deepEqual(result.series.births['000'], [1188, 1188])
  assert.equal(result.series.births['411'], undefined)
  assert.deepEqual(result.series.deaths['530'], [0, 0])
  assert.deepEqual(result.series.moves['000'], [null, 7920])
  assert.equal(periodLabel('births', '2026K3'), 'okt. 2025 – sep. 2026')
  assert.equal(periodLabel('births', '2025K4'), 'jan. 2025 – dec. 2025')
})

test('land cover retains actual survey years and includes non-cadastral areas in the national figure', () => {
  const periods = recentPeriods('AREALDK2', ['2024', '2018', '2021', '2011'])
  assert.deepEqual(periods, ['2011', '2018', '2021', '2024'])
  assert.throws(() => recentPeriods('INDKP101', ['2018', '2019', '2020', '2021', '2023', '2024', '2025']))
  const ds = cube({ ARE1: ['F2', 'E', 'F1'], OMRÅDE: ['95', '93', ...codes], Tid: periods, ENHED: ['8140'], ContentsCode: ['AREALDK2'] },
    cell => cell.ARE1 === 'E' ? (cell.OMRÅDE === '93' ? 13.3 : 15) : cell.ARE1 === 'F1' ? 3.2 : 4.1)
  const { series } = normalizeStatistics('AREALDK2', periods, ds)
  assert.equal(series.forest['000'].at(-1), 13.3)
  assert.equal(series.nature['530'].at(-1), 7.3)
  assert.notEqual(statColor('forest', 0), missingColor)
  assert.equal(statColor('groundwater', null), missingColor)
})

test('electric car share divides by all cars while emissions stay national', () => {
  const dims = { DRIV: ['20225', '20200'], OMRÅDE: ['000', ...codes], BILTYPE: ['4000101002'], BRUG: ['1000'],
    ContentsCode: ['BIL54'], Tid: ['2026M11'] }
  const ev = cube(dims, cell => cell.OMRÅDE === '530' ? 0 : cell.DRIV === '20225' ? 1 : 3)
  const { series } = normalizeStatistics('BIL54', dims.Tid, ev)
  assert.equal(series.electric['000'][0], 33.3)
  assert.equal(series.electric['530'][0], null)
  const climate = cube({ Tid: ['2025', '1990'], ENHED: ['438'], ContentsCode: ['TEMA9007'] }, cell => cell.Tid === '1990' ? 75 : 36)
  const d = normalizeStatistics('TEMA9007', ['1990', '2025'], climate)
  assert.deepEqual(d.series.emissions, { '000': [75, 36] })
})

test('estimated counters reset in Copenhagen, account for both clock changes and cease on stale data', () => {
  const spring = counterWindow('2025K4', Date.parse('2026-03-29T01:15Z'), false)
  const fall = counterWindow('2026K3', Date.parse('2026-10-25T01:15Z'), false)
  assert.equal(spring.elapsed, 135 * 60000)
  assert.equal(fall.elapsed, 195 * 60000)
  const midnight = counterWindow('2026K3', Date.parse('2026-12-21T23:00Z'), false)
  assert.equal(estimateCount(59823, midnight).count, 0)
  assert.equal(estimateCount(null, spring), null)
  assert.equal(estimateCount(50000, counterWindow('2025K2', Date.parse('2026-12-01T04:30Z'), false)), null)
  assert.equal(counterWindow('2024', Date.parse('2025-01-03T00:00Z'), true).duration, 366 * 86400000)
  assert.equal(estimateCount(36000000, counterWindow('2025', Date.parse('2026-06-01T10:00Z'), false)).count, 49315)
  assert.ok(counterWindow('2026K3', Date.parse('2027-03-31T21:59:59Z'), false))
  assert.equal(counterWindow('2026K3', Date.parse('2027-03-31T22:00Z'), false), null)
  assert.equal(counterWindow('2024', Date.parse('2026-12-31T23:00Z'), true), null)
})

test('search combines municipality spelling and codes with social, climate and environmental indicators', () => {
  for (const [query, code, metric] of [
    ['ledighed Billund', '530', 'unemployment'], ['530 indkomst', '530', 'income'], ['Århus', '751', 'population'],
    ['Koebenhavn', '101', 'population'], ['skov Kolding', '621', 'forest'], ['Aeroe elbiler', '492', 'electric'],
    ['Herlev grundvand', '163', 'groundwater'], ['fødte', '000', 'births'],
    ['skov Gribskov', '270', 'forest'], ['Favrskov skov', '710', 'forest'],
    ['el Helsingør', '217', 'electric'], ['Høje Taastrup Kommune ledighed', '169', 'unemployment'],
  ]) assert.deepEqual(statisticResults(query)[0], { code, metric }, query)
  assert.ok(isEmissionsQuery('CO₂'))
  assert.ok(isEmissionsQuery('CO2 udledning'))
  assert.ok(isEmissionsQuery('Udledning af drivhusgasser'))
  assert.ok(isEmissionsQuery('CO₂-udledning i Danmark'))
  assert.deepEqual(statisticResults('xyznotfound'), [])
})
