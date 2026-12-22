import assert from 'node:assert/strict'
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

const { dictionaries } = await import('../lib/i18n/locale.ts')
const { flightStatus, placeAliases, placeName, roadTitle, siteName, sourceTime, vehicleName, warningArea, warningEvent } = await import('../lib/i18n/source.ts')
const { dateLabel, dayLabel, formatNumber, longDateLabel } = await import('../lib/display.ts')
const { expectedDay, gateLabel } = await import('../lib/boardDisplay.ts')
const { CITIES, describeWeather } = await import('../lib/forecast.ts')
const { knotsLabel, shipName } = await import('../lib/ships.ts')
const { roadLocation } = await import('../lib/roads.ts')
const { energySites, vehicleResults } = await import('../lib/list-navigation.ts')
const { areaName, isEmissionsQuery, metricIds, periodLabel, statisticResults, statNumber } = await import('../lib/statistics.ts')
const { ROAD_CATEGORIES, VEHICLE_TYPES } = await import('../lib/map/palette.ts')
const { getBaseStyle } = await import('../lib/map/baseStyles.ts')
const { enumCodec, setCodec } = await import('../lib/hooks/useLocalStorageState.ts')

/** Every text as [path, value]. Functions run once with filled and once with empty arguments. */
function texts(node, path = []) {
  if (typeof node === 'string') return [[path.join('.'), node]]
  if (typeof node === 'function') {
    return [['7', '7', '7'], [false, false, false]].flatMap((args, i) => {
      try { return texts(node(...args), [...path, 'call' + i]) }
      catch (error) { if (i) return []; throw error }
    })
  }
  return Object.entries(node).flatMap(([key, value]) => texts(value, [...path, key]))
}
const shape = (node, path = '') => typeof node === 'object'
  ? Object.keys(node).sort().flatMap(key => shape(node[key], path + '.' + key)) : [path + ':' + typeof node]


test('both dictionaries have the same shape and no empty text', () => {
  const { da, en } = dictionaries
  const comparable = ({ meta, ...rest }) => ({ ...rest, meta: { ...meta, keywords: meta.keywords.join() } })
  assert.deepEqual(shape(comparable(en)), shape(comparable(da)))
  for (const [locale, dictionary] of Object.entries(dictionaries)) {
    for (const [path, value] of texts(dictionary)) {
      // A plain count has no unit.
      if (!/^metrics\..*\.unit$/.test(path)) assert.ok(value.trim(), `${locale}.${path} is empty`)
      assert.doesNotMatch(value, /undefined|NaN|\[object/, `${locale}.${path}`)
    }
  }
})

test('the English dictionary holds no untranslated Danish', () => {
  const danish = Object.fromEntries(texts(dictionaries.da))
  const shared = ['DMI', 'transport', 'Transport', 'Information', 'Offline', 'Live', 'Status', 'Regional', 'Bus', 'Metro', 'Sport', '']
  for (const [path, value] of texts(dictionaries.en)) {
    if (danish[path] === value) assert.ok(shared.includes(value) || path.startsWith('statistics.under'), `${path}: ${value}`)
    assert.doesNotMatch(value.replaceAll('øre', '').replace('Christiansø', '').replace('Sønderborg', ''), /[æøå]/i, path)
  }
})

test('every finite set on the map has a name in both languages', () => {
  for (const { vehicleTypes, roadCategories } of Object.values(dictionaries)) {
    for (const { type } of VEHICLE_TYPES) assert.ok(vehicleTypes[type], type)
    for (const { category } of ROAD_CATEGORIES) assert.ok(roadCategories[category], category)
  }
})

test('numbers and dates follow the language and default to Danish', () => {
  assert.equal(formatNumber(1234567.891, 2), '1.234.567,89')
  assert.equal(formatNumber(1234567.891, 2, 'en'), '1,234,567.89')
  assert.equal(formatNumber(null, 0, 'en'), '–')
  // Half past eleven in the evening UTC is already the next day in Denmark.
  assert.equal(dateLabel('2026-12-21T23:30:00Z'), '22. dec.')
  assert.equal(dateLabel('2026-12-21T23:30:00Z', 'en'), '22 Dec')
  assert.equal(longDateLabel('2026-05-02T10:00:00Z'), '2. maj 2026')
  assert.equal(longDateLabel('2026-05-02T10:00:00Z', 'en'), '2 May 2026')
  const now = '2026-12-22T10:00:00Z'
  assert.deepEqual(['2026-12-22T01:00:00Z', '2026-12-21T01:00:00Z'].map(day => dayLabel(day, now)), ['I dag', 'I går'])
  assert.deepEqual(['2026-12-22T01:00:00Z', '2026-12-21T01:00:00Z'].map(day => dayLabel(day, now, 'en')), ['Today', 'Yesterday'])
  assert.match(dayLabel('2026-12-20T10:00:00Z', now, 'en'), /^Sunday,? 20 December$/)
  assert.deepEqual([knotsLabel(12.34), knotsLabel(0)], ['12,3 knob', 'Ligger stille'])
  assert.deepEqual([knotsLabel(12.34, 'en'), knotsLabel(0, 'en')], ['12.3 knots', 'Not moving'])
})

test('statistics have English periods, units and names', () => {
  assert.equal(periodLabel('population', '2026M11'), '1. nov. 2026')
  assert.equal(periodLabel('population', '2026M11', false, 'en'), '1 Nov 2026')
  assert.equal(periodLabel('births', '2026K3'), 'okt. 2025 – sep. 2026')
  assert.equal(periodLabel('births', '2026K3', false, 'en'), 'Oct 2025 – Sep 2026')
  assert.deepEqual([periodLabel('births', '2026K3', true), periodLabel('births', '2026K3', true, 'en')], ['K3 2026', 'Q3 2026'])
  assert.deepEqual([statNumber('income', 1234), statNumber('income', 1234, 'en')], ['1.234 kr.', '1,234 DKK'])
  assert.deepEqual([statNumber('unemployment', 3.4), statNumber('unemployment', 3.4, 'en')], ['3,4 %', '3.4%'])
  assert.deepEqual([areaName('101'), areaName('101', 'en'), areaName('751', 'en')], ['København', 'Copenhagen', 'Aarhus'])
  assert.deepEqual([areaName('000'), areaName('000', 'en')], ['Hele landet', dictionaries.en.statistics.country])
  for (const { metrics } of Object.values(dictionaries)) assert.deepEqual(Object.keys(metrics).sort(), [...metricIds].sort())
})

test('statistics search accepts both languages', () => {
  const first = query => statisticResults(query)[0]
  assert.deepEqual(first('unemployment Kolding'), first('ledighed Kolding'))
  assert.deepEqual(first('income in Copenhagen'), { metric: 'income', code: '101' })
  assert.deepEqual(statisticResults('Denmark'), statisticResults('Danmark'))
  assert.deepEqual(statisticResults('climate'), statisticResults('klima'))
  assert.ok(isEmissionsQuery('greenhouse gas emissions') && isEmissionsQuery('drivhusgas'))
  assert.equal(isEmissionsQuery('Greve'), false)
})

test('weather, board and road labels exist in English', () => {
  assert.deepEqual([describeWeather('clearsky_day'), describeWeather('clearsky_day', 'en')], ['Solrigt', 'Sunny'])
  assert.deepEqual([shipName('Skib 219000001'), shipName('Skib 219000001', 'en'), shipName('Skibladner', 'en')],
    ['Skib 219000001', 'Ship 219000001', 'Skibladner'])
  assert.deepEqual([roadLocation({}), roadLocation({}, 'en')], ['Trafikhændelse', 'Traffic incident'])
  assert.equal(roadLocation({ title: 'Vejarbejde', header: 'Vejarbejde - E45 ved Vejle' }, 'en'), 'E45 ved Vejle')
  const baggage = { airport: 'AAR', direction: 'A' }
  assert.deepEqual([gateLabel(baggage), gateLabel(baggage, 'en')], ['Bagage', 'Baggage'])
  const late = { scheduledDate: '2026-12-21', scheduled: '23:50', expected: '00:20' }
  assert.deepEqual([expectedDay(late), expectedDay(late, 'en')], ['22. dec.', '22 Dec'])
})

test('source terms are translated, and unknown ones stay marked as Danish', () => {
  assert.deepEqual(warningEvent('Gult varsel om kraftig regn', 'en'), { text: 'Yellow warning: heavy rain' })
  assert.deepEqual(warningEvent('Gult varsel om kraftig regn'), { text: 'Gult varsel om kraftig regn' })
  assert.deepEqual(warningEvent('Helt ny varseltype', 'en'), { text: 'Helt ny varseltype', lang: 'da' })
  assert.deepEqual(warningArea('Fyn, Sydjylland', 'en'), { text: 'Funen, South Jutland' })
  assert.deepEqual(warningArea('Fyn, Et andet sted', 'en'), { text: 'Fyn, Et andet sted', lang: 'da' })
  assert.deepEqual(roadTitle('Spærret vej/område (vejarbejde i gang)', 'en'), { text: 'Road or area closed (roadworks in progress)' })
  assert.deepEqual(roadTitle('Vejarbejde (noget andet)', 'en'), { text: 'Vejarbejde (noget andet)', lang: 'da' })
  assert.deepEqual(sourceTime('22-12-2026 kl. 09:25', 'en'), { text: '22 December 2026 at 09:25' })
  assert.deepEqual(sourceTime('Indtil videre', 'en'), { text: 'Indtil videre', lang: 'da' })
  assert.deepEqual([flightStatus('Aflyst'), flightStatus('Aflyst', 'en'), flightStatus('Boarding', 'en')], ['Aflyst', 'Cancelled', 'Boarding'])
  assert.equal(vehicleName('Lokaltog 910R', 'en'), 'Local train 910R')
  assert.equal(siteName('Horns Rev 3', 'en'), 'Horns Rev 3')
})

test('places keep their Danish key and are found by either name', () => {
  assert.equal(placeName('København'), 'København')
  assert.equal(placeName('København Lufthavn (Kastrup)', 'en'), 'Copenhagen Airport (Kastrup)')
  assert.equal(placeName('Romalt', 'en'), 'Romalt')
  assert.match(placeAliases('København H'), /København H.*Copenhagen H/)
  assert.match(placeAliases('Copenhagen Kastrup Airport'), /København/)
  assert.ok(CITIES.some(city => city.name === 'København'))
  const vehicle = { jid: '1', lon: 12, lat: 55, name: 'Lokaltog 910R', type: 'regional', destination: 'København H' }
  const aliases = name => vehicleName(name, 'en') + ' ' + placeAliases(name)
  for (const query of ['local train', 'lokaltog', 'copenhagen', 'københavn']) {
    const { targets } = vehicleResults([vehicle], { query, type: '', limit: 5 }, aliases)
    // The selection keeps the source name, so the map finds the same train.
    assert.equal(targets[0]?.name, 'Lokaltog 910R', query)
  }
  const park = { geometry: { type: 'Point', coordinates: [12, 55] }, properties: { name: 'Thor (u. bygning)', capacity_mw: 1, year: 2027, turbines: 72 } }
  assert.equal(energySites('turbine', [park], 'under construction', name => siteName(name, 'en')).length, 1)
})

test('switching languages keeps stored city and filter keys independent of display labels', () => {
  const city = enumCodec(CITIES.map(c => c.name))
  const stored = JSON.stringify(city.serialize('København'))
  const key = city.parse(JSON.parse(stored))
  assert.equal(placeName(key, 'en'), 'Copenhagen')
  assert.equal(city.parse('Copenhagen'), null)
  assert.equal(city.serialize(key), 'København')
  const vehicles = setCodec(VEHICLE_TYPES.map(v => v.type))
  assert.deepEqual(vehicles.serialize(vehicles.parse(['stog', 'S-train', 'S-tog'])), ['stog'])
  assert.deepEqual(vehicles.parse([]), new Set())
})

test('vector map styles cache place and water labels independently for each language', async t => {
  const requests = t.mock.method(globalThis, 'fetch', async () => Response.json({
    version: 8, sources: {}, layers: ['place', 'water_name'].map(id => ({
      id, type: 'symbol', 'source-layer': id, layout: { 'text-field': 'original' },
    })),
  }))
  const [da, en, same] = await Promise.all([getBaseStyle('dark'), getBaseStyle('dark', 'en'), getBaseStyle('dark', 'da')])
  assert.equal(requests.mock.callCount(), 2)
  assert.equal(same, da)
  for (const layer of da.layers) {
    assert.deepEqual(layer.layout['text-field'], ['coalesce', ['get', 'name:da'], ['get', 'name']])
  }
  for (const layer of en.layers) {
    assert.deepEqual(layer.layout['text-field'], ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name']])
  }
})

test('source words that match object members keep their wording', () => {
  assert.deepEqual(roadTitle('constructor', 'en'), { text: 'constructor', lang: 'da' })
  assert.doesNotThrow(() => warningEvent('Gult varsel om constructor', 'en'))
  assert.equal(vehicleName('constructor 1', 'en'), 'constructor 1')
})

test('list totals group thousands in both languages', () => {
  assert.equal(dictionaries.en.ships.count(1581, 1022), '1,581 ships · 1,022 under way')
  assert.equal(dictionaries.da.ships.count(1581, 422), '1.581 skibe · 422 sejler')
  assert.equal(dictionaries.en.transit.count(1200), '1,200 vehicles')
})

test('feed text decodes character references once', async () => {
  const { decodeEntities } = await import('../lib/api/entities.ts')
  assert.equal(decodeEntities('50&nbsp;km/t. &oslash; &#229; &ukendt; &amp;lt;'), '50 km/t. ø å &ukendt; &lt;')
})

test('road events in the Copenhagen municipality are found by its English name', () => {
  assert.match(placeAliases('Københavns'), /Copenhagen/)
  assert.match(placeAliases('Københavns'), /Københavns/)
})
