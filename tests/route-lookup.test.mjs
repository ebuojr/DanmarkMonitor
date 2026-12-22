import assert from 'node:assert/strict'
import test from 'node:test'

const { lookupRoutes } = await import('../lib/api/adsbdb.ts')
const airport = iata => ({ iata_code: iata, municipality: iata, name: iata, latitude: 55, longitude: 12 })
const route = { response: { flightroute: { airline: { name: 'SAS' }, origin: airport('CPH'), destination: airport('OSL') } } }

test('a new server resolves a full map in one go, remembers it and shares known routes', async t => {
  let calls = 0
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    calls++
    assert.equal(options.next.revalidate, 21_600)
    return Response.json(route)
  })
  const signs = Array.from({ length: 60 }, (_, i) => 'FULL' + i)
  const found = await lookupRoutes(signs, 72)
  assert.equal([...found.values()].filter(Boolean).length, 60)
  await lookupRoutes(signs, 72)
  assert.equal(calls, 60)
})

test('a slow route service cannot hold the aircraft back', async t => {
  let clock = Date.now()
  t.mock.method(Date, 'now', () => clock)
  t.mock.method(globalThis, 'fetch', async () => { clock += 1_000; return Response.json(route) })
  const found = await lookupRoutes(Array.from({ length: 60 }, (_, i) => 'SLOW' + i), 72)
  assert.ok(found.size > 0 && found.size < 20)
})
