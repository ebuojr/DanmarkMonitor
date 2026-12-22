import assert from 'node:assert/strict'
import test from 'node:test'
import { createReducer } from '../scripts/ships-reduce.mjs'
import { replayMoment, shipAt, wake } from '../lib/ships.ts'

const row = (time, { mmsi = '219000001', lat = '55.5', lon = '11', sog = '10', name = 'TEST', type = 'Cargo', mobile = 'Class A', length = '90' } = {}) =>
  ['19/12/2026 ' + time, mobile, mmsi, lat, lon, 'Under way', '', sog, '90', '90', '', '', name, type, '', '12', length, 'GPS', '5', 'AARHUS', '', 'AIS'].join(',')

test('the reducer thins tracks, drops private boats, bad positions and other days', () => {
  const r = createReducer('2026-12-19')
  r.line('# Timestamp,Type of mobile')
  r.line(row('10:00:00'))
  r.line(row('10:01:00', { lon: '11.01' })) // inside the three minutes
  r.line(row('10:04:00', { lon: '14' })) // an impossible jump
  r.line(row('10:06:00', { lon: '11.03' }) + '\r')
  for (const type of ['Pleasure', 'Sailing', 'Military']) {
    r.line(row('10:00:00', { mmsi: '21900000' + type.length, type }))
    r.line(row('10:10:00', { mmsi: '21900000' + type.length, type }))
  }
  r.line(row('10:00:00', { mmsi: '219000555', mobile: 'Class B' }))
  r.line(row('10:00:00', { mmsi: '219000556', lat: '91', lon: '181' }))
  r.line(row('10:20:00').replace('19/12/2026', '20/12/2026'))
  const { hours, ships } = r.finish()
  assert.equal(ships, 1)
  assert.deepEqual(hours[10][0].track, [36000, 11, 55.5, 10, 36360, 11.03, 55.5, 10])
  assert.deepEqual([hours[10][0].type, hours[10][0].length, hours[10][0].to], ['cargo', 90, 'AARHUS'])
  assert.equal(hours[14].length, 0)
})

test('a ship moves between reports, points along its course and disappears in a gap', () => {
  const ship = { id: 1, name: 'A', type: 'cargo', length: 1, to: '', track: [0, 11, 55, 10, 600, 11.2, 55, 10, 9000, 12, 55, 10] }
  const now = shipAt(ship, 300)
  assert.ok(Math.abs(now.lon - 11.1) < 1e-9)
  assert.equal(Math.round(now.course), 90)
  assert.equal(shipAt(ship, -1), null)
  assert.ok(shipAt(ship, 700))
  assert.equal(shipAt(ship, 5000), null)
  assert.deepEqual(wake(ship, 300).at(-1), [now.lon, now.lat])
  assert.ok(wake(ship, 9000).every(([lon]) => lon === 12))
  assert.equal(shipAt({ ...ship, track: [0, 11, 55, 0, 600, 11, 55, 0] }, 60).course, null)
})

test('the replay keeps the time of day', () => {
  assert.equal(new Date(replayMoment('2026-12-19', Date.parse('2026-12-22T08:15:00Z'))).toISOString(), '2026-12-19T08:15:00.000Z')
})

test('a later excluded AIS type removes the entire day, even on a report without a usable position', () => {
  const reducer = createReducer('2026-12-19')
  const reports = [
    { type: 'Military', lat: '', lon: '' },
    { type: 'Sailing', lat: '91', lon: '181' },
    { type: 'Pleasure', lon: '16.6' },
    { type: 'Military' },
    { type: 'Sailing' },
    { type: 'Pleasure' },
    { type: 'Cargo' },
  ]
  for (const [i, report] of reports.entries()) {
    const vessel = { mmsi: '21900000' + i, name: 'TEST' + i, type: i < 3 ? 'Undefined' : 'Other' }
    reducer.line(row('00:01:00', vessel))
    reducer.line(row('00:05:00', vessel))
    reducer.line(row('23:58:00', { ...vessel, ...report }))
  }
  const { hours } = reducer.finish()
  assert.deepEqual([...new Set(hours.flat().map(s => s.name))], ['TEST6'])
})

test('switching hour files preserves interpolation and the last position until it expires', () => {
  const reducer = createReducer('2026-12-19')
  reducer.line(row('09:54:00'))
  reducer.line(row('09:58:00', { lon: '11.01' }))
  reducer.line(row('09:58:00', { mmsi: '219000002', name: 'CROSSING' }))
  reducer.line(row('10:02:00', { mmsi: '219000002', name: 'CROSSING', lon: '11.02' }))
  const { hours } = reducer.finish()
  const boundary = 10 * 3600
  for (const before of hours[9]) {
    const after = hours[10].find(s => s.id === before.id)
    assert.ok(after, before.name + ' was dropped at the hour')
    assert.deepEqual(shipAt(after, boundary), shipAt(before, boundary))
    if (before.name === 'TEST') {
      assert.ok(shipAt(after, boundary + 13 * 60))
      assert.equal(shipAt(after, boundary + 13 * 60 + 1), null)
    }
  }
})

test('UTC midnight restarts the recorded day without drawing a route from the evening', () => {
  const reducer = createReducer('2026-12-19')
  reducer.line(row('00:00:00'))
  reducer.line(row('00:04:00', { lon: '11.01' }))
  reducer.line(row('23:59:00', { lon: '12' }))
  const { hours } = reducer.finish()
  const midnight = Date.parse('2026-07-01T00:00:00Z')
  const at = now => new Date(replayMoment('2026-12-19', now)).toISOString()
  assert.equal(at(midnight - 1), '2026-12-19T23:59:59.999Z')
  assert.equal(at(midnight), '2026-12-19T00:00:00.000Z')
  assert.equal(shipAt(hours[23][0], 86399).lon, 12)
  assert.equal(shipAt(hours[23][0], 0), null)
  assert.equal(shipAt(hours[0][0], 0).lon, 11)
  assert.ok(wake(hours[0][0], 0).every(([lon]) => lon === 11))
})
