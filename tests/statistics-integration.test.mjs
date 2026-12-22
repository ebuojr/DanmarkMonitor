import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { registerHooks } from 'node:module'
import test from 'node:test'
import municipalities from '../lib/data/municipalities.json' with { type: 'json' }

registerHooks({
  resolve(specifier, context, next) {
    if (!specifier.startsWith('@/')) return next(specifier, context)
    const json = specifier.endsWith('.json')
    const url = new URL('../' + specifier.slice(2) + (json ? '' : '.ts'), import.meta.url)
    return json ? { url: url.href, shortCircuit: true, importAttributes: { type: 'json' } } : next(url.href, context)
  },
})
const { GET } = await import('../app/api/statistics/route.ts')
const request = table => GET(new Request('https://localhost/api/statistics?table=' + table))
const areas = ['000', '411', ...municipalities.map(m => m.code)]
const updated = '2026-11-23T07:00:00Z'
const metadata = periods => Response.json({
  active: true, variables: [{ time: true, values: periods.map(id => ({ id })) }],
})

test('municipal boundaries have no crossing edges within or between polygons', async () => {
  const { features } = JSON.parse(await readFile(new URL('../public/maps/kommuner.geojson', import.meta.url), 'utf8'))
  const edges = []
  for (const { properties, geometry } of features) {
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
    for (const polygon of polygons) for (const ring of polygon) {
      for (let i = 1; i < ring.length; i++) {
        const a = ring[i - 1], b = ring[i]
        edges.push({ code: properties.code, a, b, west: Math.min(a[0], b[0]), east: Math.max(a[0], b[0]) })
      }
    }
  }
  // Use the published coordinates at full precision. Only a strict crossing
  // puts the ends of each segment on opposite sides of the other line.
  // Shared borders and endpoints are expected between adjacent areas.
  const side = ([x, y], [u, v], [p, q]) => (u - x) * (q - y) - (v - y) * (p - x)
  edges.sort((a, b) => a.west - b.west)
  const crossings = []
  for (const [i, edge] of edges.entries()) {
    const { a, b } = edge
    for (let j = i + 1; j < edges.length && edges[j].west <= edge.east; j++) {
      const { a: c, b: d } = edges[j]
      if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) {
        crossings.push([edge.code, a, b, edges[j].code, c, d])
      }
    }
  }
  assert.deepEqual(crossings, [])
})

// These tables have one selected category for each non-geographic, non-time axis.
function observations(table, periods, filters, codes, read) {
  const domains = { OMRÅDE: codes, Tid: periods, ...filters, ContentsCode: [table] }
  const dimension = { id: Object.keys(domains), size: Object.values(domains).map(values => values.length) }
  for (const [axis, values] of Object.entries(domains)) {
    dimension[axis] = { category: { index: Object.fromEntries(values.map((id, i) => [id, i])) } }
  }
  const value = codes.flatMap(code => periods.map(period => read(code, period)))
  return Response.json({ dataset: { dimension, value, updated } })
}

test('statistics route shares in-flight reads, isolates a failed table and refreshes after one hour', async t => {
  let now = Date.parse('2026-12-01T10:00:00Z')
  t.mock.method(Date, 'now', () => now)
  t.mock.method(console, 'error', () => {})
  const years = ['2019', '2020', '2021', '2022', '2023', '2024', '2025']
  const water = { VANDTYP: ['GVAND'], INDKAT: ['100'] }
  const income = { ENHED: ['116'], KOEN: ['MOK'], INDKOMSTTYPE: ['100'] }
  let fail = true
  let latest = 370.8
  const upstream = t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (url.includes('/tableinfo/')) {
      if (fail && url.includes('INDKP101')) return new Response('upstream unavailable', { status: 503 })
      return metadata([...years, '2018'].reverse())
    }
    const { table, variables } = JSON.parse(init.body)
    const filters = table === 'VANDIND' ? water : income
    assert.deepEqual(Object.fromEntries(variables.map(v => [v.code, v.values])), { OMRÅDE: ['*'], ...filters, Tid: years })
    return observations(table, [...years].reverse(), filters, areas, (code, year) => {
      if (table === 'INDKP101') return 300119
      if (code === '163') return null
      if (code === '000') return year === '2025' ? latest : 377.1
      return 0
    })
  })

  const [a, b, outage] = await Promise.all([request('VANDIND'), request('VANDIND'), request('INDKP101')])
  assert.equal(upstream.mock.callCount(), 3)
  assert.equal(a.status, 200)
  assert.match(a.headers.get('cache-control'), /s-maxage=1800/)
  const first = await a.json()
  assert.deepEqual(await b.json(), first)
  assert.equal(first.updatedAt, updated)
  assert.deepEqual(first.periods, years)
  const rows = first.series.groundwater
  assert.equal(Object.keys(rows).length, 99)
  assert.equal(rows['411'], undefined)
  assert.deepEqual(rows['000'].slice(-2), [377.1, 370.8])
  assert.equal(rows['163'].at(-1), null)
  assert.equal(rows['101'].at(-1), 0)
  assert.equal(outage.status, 502)
  assert.doesNotMatch(await outage.text(), /upstream unavailable/)

  fail = false
  now += 5001
  const recovered = await (await request('INDKP101')).json()
  assert.equal(recovered.series.income['000'].at(-1), 300119)
  latest = 371.2
  now += 3_594_998
  assert.deepEqual(await (await request('VANDIND')).json(), first)
  assert.equal(upstream.mock.callCount(), 5)
  now += 1
  const refreshed = await (await request('VANDIND')).json()
  assert.equal(refreshed.series.groundwater['000'].at(-1), 371.2)
  assert.equal(upstream.mock.callCount(), 7)
})

test('an incomplete municipal release and invalid unemployment rates fail until corrected', async t => {
  let now = Date.parse('2026-12-01T10:00:00Z')
  t.mock.method(Date, 'now', () => now)
  t.mock.method(console, 'error', () => {})
  const periods = Array.from({ length: 25 }, (_, i) =>
    (2024 + Math.floor(i / 12)) + 'M' + String(1 + i % 12).padStart(2, '0'))
  let codes = areas.filter(code => code !== '530')
  let rate = 2.9
  t.mock.method(globalThis, 'fetch', async url => url.includes('/tableinfo/') ? metadata(periods)
    : observations('AUP01', periods, { KØN: ['TOT'], ALDER: ['TOT'] }, codes, () => rate))
  assert.equal((await request('AUP01')).status, 502)
  now += 5001
  codes = areas
  rate = 101
  assert.equal((await request('AUP01')).status, 502)
  now += 5001
  rate = 2.9
  const result = await (await request('AUP01')).json()
  assert.equal(result.series.unemployment['530'].at(-1), 2.9)
})
