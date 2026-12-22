import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'

registerHooks({
  resolve(specifier, context, next) {
    return next(specifier.startsWith('@/') ? new URL('../' + specifier.slice(2) + '.ts', import.meta.url).href : specifier, context)
  },
})
const { cityName } = await import('../lib/i18n/source.ts')
const { copenhagenFlights, minutesToLanding } = await import('../lib/copenhagenFlights.ts')

const now = Date.parse('2026-12-22T13:02:00Z')
const place = (iata, municipality = '') => ({ iata, municipality, name: '', lat: 0, lon: 0, countryIso: '' })
const plane = (id, from, to, changes = {}) => ({
  id, callsign: id, lat: 54.2, lon: 12.656, alt: 20000, heading: 0, speed: 400, category: '',
  route: { airline: '', origin: place(from), destination: place(to) }, routeMismatch: false, ...changes,
})
const ids = (aircraft, direction) => copenhagenFlights(aircraft, direction, now).map(f => f.aircraft.id)

test('Copenhagen keeps only confirmed routes in the chosen direction, nearest first', () => {
  const aircraft = [
    plane('far', 'MUC', 'CPH'), plane('near', 'AMS', 'CPH', { lat: 55.2 }),
    plane('out', 'CPH', 'MUC', { heading: 180 }), plane('billund', 'AMS', 'BLL'),
    plane('off', 'MUC', 'CPH', { routeMismatch: true }), plane('unknown', '', '', { route: null }),
    plane('round', 'CPH', 'CPH'),
  ]
  assert.deepEqual(ids(aircraft, 'A'), ['near', 'far'])
  assert.deepEqual(ids(aircraft, 'D'), ['out'])
})

test('a distant aircraft on the opposite course is flying another leg, but turns near the airport are normal', () => {
  assert.deepEqual(ids([plane('away', 'MUC', 'CPH', { heading: 180 })], 'A'), [])
  assert.deepEqual(ids([plane('back', 'CPH', 'MUC', { heading: 0 })], 'D'), [])
  assert.deepEqual(ids([plane('turning', 'MUC', 'CPH', { lat: 55.3, heading: 180 })], 'A'), ['turning'])
  assert.deepEqual(ids([plane('climbing', 'CPH', 'OSL', { lat: 55.5, heading: 0 })], 'D'), ['climbing'])
})

test('landing times are rounded, never in the past, and only given to arrivals', () => {
  const [far] = copenhagenFlights([plane('far', 'MUC', 'CPH')], 'A', now)
  assert.equal(far.landing % 300_000, 0)
  assert.ok(far.landing > now && far.landing < now + 40 * 60_000)
  const [near] = copenhagenFlights([plane('near', 'MUC', 'CPH', { lat: 55.55 })], 'A', now)
  assert.equal(near.landing, null)
  const [out] = copenhagenFlights([plane('out', 'CPH', 'MUC', { heading: 180 })], 'D', now)
  assert.equal(out.landing, undefined)
  for (let minute = 0; minute < 5; minute++) for (let km = 1; km < 400; km += 7) {
    const at = now + minute * 60_000
    const [f] = copenhagenFlights([plane('x', 'MUC', 'CPH', { lat: 55.6179 - km / 111.2 })], 'A', at)
    assert.ok(f.landing === null || f.landing > at)
  }
})

test('the estimate grows with distance and tolerates a slow or missing speed', () => {
  assert.ok(minutesToLanding(50, 250) < minutesToLanding(200, 400))
  assert.ok(minutesToLanding(300, 480) < minutesToLanding(300, 300))
  assert.ok(Number.isFinite(minutesToLanding(300, 0)))
})

test('city names come from our own list, then from the route', () => {
  const [known] = copenhagenFlights([plane('a', 'MUC', 'CPH')], 'A', now)
  assert.equal(known.city, 'Munich')
  assert.equal(cityName(known.city, 'da'), 'München')
  assert.equal(cityName(known.city, 'en'), 'Munich')
  assert.equal(cityName('Belgrade', 'da'), 'Beograd')
  assert.equal(cityName('München', 'en'), 'Munich')
  const route = { airline: '', origin: place('ZZZ', 'Somewhere'), destination: place('CPH') }
  assert.equal(copenhagenFlights([plane('b', '', '', { route })], 'A', now)[0].city, 'Somewhere')
  route.origin = { ...place('', ''), name: 'Some Airfield' }
  assert.equal(copenhagenFlights([plane('c', '', '', { route })], 'A', now)[0].city, 'Some Airfield')
})
