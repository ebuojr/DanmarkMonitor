import test from 'node:test'
import assert from 'node:assert/strict'
import { energySites, vehicleResults } from '../lib/list-navigation.ts'
import { WIND_TURBINES_GEOJSON } from '../lib/data/wind-turbines.ts'
import { SOLAR_PARKS_GEOJSON } from '../lib/data/solar-parks.ts'

const train = {
  id: 'rail', jid: 'trip-1', name: 'IC 42', type: 'ic', destination: 'København H', lon: 10.1, lat: 55.2,
}

test('filter the full vehicle feed before limiting rows and pass the selected journey to the map', () => {
  const vehicles = [
    { ...train, type: 'bus', jid: 'replacement' },
    { ...train, destination: 'Aarhus', jid: 'other' },
    train,
    { ...train, jid: 'trip-2' },
  ]
  const results = vehicleResults(vehicles, { type: 'ic', query: '  kobenhavn 42 ', limit: 1 })
  assert.equal(results.total, 2)
  assert.deepEqual(results.targets, [{
    kind: 'vehicle', jid: 'trip-1', name: 'IC 42', type: 'ic', destination: 'København H', lon: 10.1, lat: 55.2,
  }])
})

test('vehicles need an actual journey and usable coordinates, but a destination may be unknown', () => {
  const { targets, total } = vehicleResults([
    { ...train, jid: '' }, { ...train, jid: undefined }, { ...train, lon: NaN }, { ...train, lat: 91 }, { ...train, destination: '' },
  ], { type: '', query: '', limit: 60 })
  assert.equal(total, 1)
  assert.equal(targets[0].destination, '')
})

test('every mapped wind and solar site keeps its coordinates, capacity and known details', () => {
  for (const [kind, { features }] of [['turbine', WIND_TURBINES_GEOJSON], ['solar', SOLAR_PARKS_GEOJSON]]) {
    const sites = energySites(kind, features, '')
    assert.ok(sites.length > 0)
    assert.equal(sites.length, features.length)
    for (const [i, site] of sites.entries()) {
      const { geometry, properties } = features[i]
      assert.equal(site.kind, kind)
      assert.deepEqual([site.lon, site.lat], geometry.coordinates)
      assert.equal(site.props.name, properties.name)
      assert.equal(site.props.capacity_mw, properties.capacity_mw)
      assert.equal(site.props.year, properties.year)
      assert.equal(site.props.turbines, properties.turbines)
    }
  }
})

test('Danish site search excludes non-point or invalid locations even when their names match', () => {
  const properties = { name: 'Lyså Øst', capacity_mw: 23.9, year: null }
  const sites = energySites('solar', [
    { properties, geometry: null },
    { properties, geometry: { type: 'LineString', coordinates: [[11, 55], [12, 56]] } },
    { properties, geometry: { type: 'Point', coordinates: [null, 55] } },
    { properties: { ...properties, name: 'Lyså Vest' }, geometry: { type: 'Point', coordinates: [11, 55] } },
    { properties, geometry: { type: 'Point', coordinates: [12, 56] } },
  ], 'LYSA ost')
  assert.deepEqual(sites, [{ kind: 'solar', lon: 12, lat: 56, props: properties }])
})
