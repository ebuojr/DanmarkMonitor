import test from 'node:test'
import assert from 'node:assert/strict'
import { CITIES, nearestObservation, currentHour, readForecast, hasFreshWarnings } from '../lib/forecast.ts'
import { roadLocation, selectedIncident } from '../lib/roads.ts'
import { timeLabel, formatNumber } from '../lib/display.ts'

test('an all-clear needs a recent, successful warning check independent of observation time', () => {
  const now = Date.parse('2026-09-10T05:30:00Z')
  const response = {
    data: { warningsAvailable: true, warnings: [], warningsCheckedAt: '2026-09-10T05:27:00Z', updatedAt: new Date(now).toISOString() },
  }
  assert.ok(hasFreshWarnings(response, now, true))
  assert.equal(hasFreshWarnings(response, now, false), false)
  assert.equal(hasFreshWarnings(response, now + 121_000, true), false)
  assert.equal(hasFreshWarnings({ ...response, stale: true }, now, true), false)
  assert.equal(hasFreshWarnings({ data: { ...response.data, warningsAvailable: false } }, now, true), false)
  assert.equal(hasFreshWarnings({ data: { ...response.data, warningsCheckedAt: undefined } }, now, true), false)
})

test('city measurements are local, finite and preserve a measured zero', () => {
  const [capital, aarhus] = CITIES
  const stations = [
    { ...capital, temperature: NaN }, { ...aarhus, temperature: 7 },
    { ...capital, lat: capital.lat + .02, temperature: 0 },
  ]
  assert.equal(nearestObservation(capital, stations).temperature, 0)
  assert.equal(nearestObservation(CITIES.find(c => c.name === 'Rønne'), stations), undefined)
  assert.equal(capital.zone, 'dk2')
  assert.equal(aarhus.zone, 'dk1')
})

test('forecast hours roll over at the exact UTC boundary and expired forecasts are rejected', () => {
  const now = Date.parse('2026-09-10T05:30:00Z')
  const payload = {
    properties: {
      meta: { updated_at: '2026-09-10T05:03:00Z' },
      timeseries: [4,5,6,7].map(hour => ({
        time: '2026-09-10T0' + hour + ':00:00Z',
        data: { instant: { details: { air_temperature: hour, wind_speed: 0 } } },
      })),
    },
  }
  const forecast = readForecast(CITIES[0], payload, now)
  assert.equal(forecast.hours.length, 3)
  assert.equal(currentHour(forecast, now).temperature, 5)
  assert.equal(currentHour(forecast, now + 30 * 60_000).temperature, 6)
  assert.equal(currentHour(forecast, now + 3 * 3_600_000), undefined)
  assert.throws(() => readForecast(CITIES[0], payload, now + 10 * 3_600_000))
})

test('Danish display respects winter, summer and missing values', () => {
  assert.equal(timeLabel('2026-12-20T23:15:00Z'), '00:15')
  assert.equal(timeLabel('2026-06-20T23:15:00Z'), '01:15')
  assert.equal(formatNumber(0, 2), '0,00')
  assert.equal(formatNumber(null), '–')
})

test('similar road reports lead with the actual location', () => {
  assert.equal(roadLocation({ title: 'Vejarbejde', header: 'Vejarbejde - Park Allé' }), 'Park Allé')
  assert.equal(roadLocation({ title: 'Spærret', kommune: 'Aarhus' }), 'Aarhus')
})

test('a selected incident follows fresh reports and expires with its source', () => {
  const key = { featureId: 'incident-2', category: 'queue' }
  const updated = { properties: { ...key, header: 'Kø på E20' }, geometry: { coordinates: [10.5, 55.3] } }
  const other = { properties: { ...key, category: 'roadwork' } }
  assert.equal(selectedIncident([other, updated], key), updated)
  assert.equal(selectedIncident([other], key), undefined)
  assert.equal(selectedIncident(undefined, key), undefined)
})
