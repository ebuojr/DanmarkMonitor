import test from 'node:test'
import assert from 'node:assert/strict'
import { parseLiveShips, shipTypeFromCode, trackLines } from '../lib/ships-live.ts'

const now = Date.parse('2026-12-22T08:20:00Z')
const vessel = (id, properties, coordinates = [11, 55]) => ({
  id, geometry: { type: 'Point', coordinates },
  properties: { kind: 'vessel', type: 70, name: 'TEST', sog: 10, cog: 90, seen: '2026-12-22T08:18:00Z', ...properties },
})

test('live ships leave out private boats, naval vessels, shore stations and old positions', () => {
  const { ships, credits } = parseLiveShips({ attribution: { aishub: '…' }, features: [
    vessel(1), vessel(2, { type: 36 }), vessel(3, { type: 37 }), vessel(4, { type: 35 }), vessel(5, { kind: 'base' }),
    vessel(6, { seen: '2026-12-22T07:00:00Z' }), vessel(7, { type: undefined, msg_type: 'StandardClassBPositionReport' }),
    { ...vessel(8), geometry: null }, vessel(9, { seen: undefined }),
  ] }, now)
  assert.deepEqual(ships.map(s => s.id), [1])
  assert.deepEqual(credits, { aishub: '…' })
})

test('unavailable speed, course and length are never drawn as measurements', () => {
  const read = properties => parseLiveShips({ features: [vessel(1, properties)] }, now).ships[0]
  assert.equal(read({ sog: 102.3 }).knots, 0)
  assert.equal(read({ sog: 102.3 }).course, null)
  assert.equal(read({ cog: 360, heading: 45 }).course, 45)
  assert.equal(read({ cog: 360, heading: 511 }).course, null)
  assert.equal(read({ cog: 0 }).course, 0)
  assert.equal(read({ sog: 0.1 }).course, null)
  assert.equal(read({ length: 556 }).length, 0)
  assert.equal(read({ name: ' ' }).name, 'Skib 1')
})

test('an empty or unexpected answer is a failure, so the recording can take over', () => {
  assert.throws(() => parseLiveShips({ features: [] }, now))
  assert.throws(() => parseLiveShips({ error: 'busy' }, now))
})

test('ship type codes map to the legend', () => {
  assert.deepEqual([30, 52, 60, 40, 79, 80, 0, 36].map(code => shipTypeFromCode(code)),
    ['fishing', 'service', 'passenger', 'passenger', 'cargo', 'tanker', 'other', null])
})

test('a track is broken where the ship was not heard', () => {
  const times = ['08:00', '08:10', '09:00', '09:05'].map(t => '2026-12-22T' + t + ':00Z')
  const coordinates = [[10, 55], [10.1, 55], [11, 55], [11.1, 55]]
  assert.deepEqual(trackLines({ geometry: { type: 'LineString', coordinates }, properties: { times } }).map(l => l.length), [2, 2])
  assert.deepEqual(trackLines({ geometry: { type: 'Point', coordinates: [10, 55] } }), [])
  assert.deepEqual(trackLines({ geometry: null }), [])
})
