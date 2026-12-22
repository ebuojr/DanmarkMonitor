import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'

// Use the same aliases as the application without a test build or a dev server.
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('@/')) {
      return next(new URL('../' + specifier.slice(2) + '.ts', import.meta.url).href, context)
    }
    return next(specifier === 'next/server' ? 'next/server.js' : specifier, context)
  },
})

const { buildPriceData, fetchElectricityPrices } = await import('../lib/api/prices.ts')
const { parseWallnot, fetchNews } = await import('../lib/api/wallnot.ts')
const { parseWarnings } = await import('../lib/api/dmi.ts')
const { fetchDisruptions, fetchVehiclePositions, fetchJourney } = await import('../lib/api/hafas.ts')

const spot = (time, area, price) => ({ TimeUTC: time, PriceArea: area, DayAheadPriceDKK: price })
const snapshot = (res) => Response.json({ err: 'OK', svcResL: [{ err: 'OK', res }] })

test('spot selects the Danish calendar day and current quarter, preserving zero and negative prices', async (t) => {
  let now = Date.parse('2026-07-14T22:29:00Z')
  t.mock.method(Date, 'now', () => now)
  const requests = t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(url.searchParams.get('start'), '2026-07-15')
    assert.equal(url.searchParams.get('end'), '2026-07-16')
    assert.deepEqual(JSON.parse(url.searchParams.get('filter')).PriceArea, ['DK1', 'DK2'])
    return Response.json({ records: [
      spot('2026-07-14T22:15:00', 'DK2', 0),
      spot('2026-07-14T22:00:00', 'DK1', 1234.56),
      spot('2026-07-14T22:15:00', 'DK1', -123.45),
    ] })
  })
  const data = await fetchElectricityPrices()
  assert.equal(data.series.length, 96)
  assert.equal(data.series[0].dk1, 123.46)
  assert.equal(data.series[0].dk2, null)
  assert.deepEqual(data.current, {
    hourDK: '2026-07-15T00:15:00', startUTC: '2026-07-14T22:15:00.000Z', dk1: -12.35, dk2: 0,
  })
  now += 60_000
  assert.equal((await fetchElectricityPrices()).current, null)
  assert.equal(requests.mock.callCount(), 1)
})

test('DST preserves repeated 02:xx quarters, skips spring gaps and never substitutes another time', () => {
  const fall = buildPriceData([
    spot('2026-10-25T00:00:00', 'DK1', 10),
    spot('2026-10-25T01:00:00', 'DK1', 20),
  ], Date.parse('2026-10-25T01:14:59Z'))
  assert.equal(fall.series.length, 100)
  assert.equal(fall.series[8].hourDK, fall.series[12].hourDK)
  assert.equal(fall.current.dk1, 2)
  assert.equal(fall.current.dk2, null)
  assert.equal(fall.partial, true)
  const spring = buildPriceData([spot('2026-03-29T00:45:00', 'DK2', 10)], Date.parse('2026-03-29T01:00:00Z'))
  assert.equal(spring.series.length, 92)
  assert.equal(spring.series[8].hourDK, '2026-03-29T03:00:00')
  assert.equal(spring.current, null)
  assert.equal(spring.isStale, true)
  assert.throws(() => buildPriceData([spot('2026-03-28T15:00:00', 'DK2', 10)], Date.parse('2026-03-29T01:00:00Z')))
})

test('Wallnot respects Danish midnight, safe direct links, duplicates and Danish characters', () => {
  const row = (time, url) => '<p class="article">' + time + ': <span class="art"><a href="' + url + '">H&#x27;er &amp; &oslash;er</a></span></p>'
  const link = 'https://dr.dk/a?b=1&amp;c=2'
  const html = '<h3>1. juli 2026</h3>' + row('00:10', link) + row('00:10', link)
    + '<h3>30. juni 2026</h3>' + row('23:40', 'https://nyheder.tv2.dk/b')
    + row('23:39', 'javascript:alert(1)') + row('23:38', 'https://dr.dk@evil.test/a')
  const rows = parseWallnot(html, Date.parse('2026-06-30T22:15:00Z'))
  assert.deepEqual(rows.map((a) => a.pubDate), ['2026-06-30T22:10:00.000Z', '2026-06-30T21:40:00.000Z'])
  assert.equal(rows[0].link, 'https://dr.dk/a?b=1&c=2')
  assert.equal(rows[0].title, "H'er & øer")
})

test('news discloses reduced coverage when Wallnot markup breaks and DR RSS works', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) => new Response(url.includes('wallnot')
    ? '<html>Unavailable</html>'
    : '<item><title><![CDATA[Nyhed]]></title><link>https://www.dr.dk/a</link><pubDate>' + new Date().toUTCString() + '</pubDate></item>'))
  const data = await fetchNews()
  assert.equal(data.partial, true)
  assert.equal(data.articles[0].source, 'DR')
})

test('DMI quiet response is distinct from broken markup and active warnings', () => {
  assert.deepEqual(parseWarnings({ warnings: null, maxCategory: null }), [])
  assert.deepEqual(parseWarnings({ warnings: [] }), [])
  assert.throws(() => parseWarnings({}))
  assert.throws(() => parseWarnings({ warnings: null, maxCategory: 3 }))
  assert.throws(() => parseWarnings({ warnings: [{}] }))
  assert.equal(parseWarnings({ warnings: [{ warningTitle: 'Storm', category: 3 }] })[0].severity, 'severe')
})

test('DMI uses newest readings by station and parameter when warnings are unavailable', async (t) => {
  const { fetchWeatherData } = await import('../lib/api/dmi.ts?observations')
  const now = Date.now()
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.includes('WarningOverview')) return new Response(null, { status: 503 })
    if (url.includes('/station/')) return Response.json({ features: [{ properties: { stationId: '01', name: 'Testby' } }] })
    const parameterId = new URL(url).searchParams.get('parameterId')
    const sample = (value, minutes) => ({
      properties: { stationId: '01', parameterId, observed: new Date(now - minutes * 60_000).toISOString(), value },
      geometry: { type: 'Point', coordinates: [10, 56] },
    })
    return Response.json({ features: [sample({ temp_dry: 0, humidity: 75, wind_speed: 4 }[parameterId], 5), sample(18, 15)] })
  })
  const data = await fetchWeatherData()
  assert.equal(data.warningsAvailable, false)
  assert.equal(data.stationsAvailable, true)
  assert.equal(data.partial, true)
  assert.deepEqual(data.stations[0], {
    stationId: '01', name: 'Testby', lon: 10, lat: 56, temperature: 0,
    observedAt: new Date(now - 300_000).toISOString(), windSpeed: 4, humidity: 75,
  })
})

test('missing generation or stale measurements never become zero production', async (t) => {
  const { fetchEnergyData } = await import('../lib/api/energinet.ts')
  const row = {
    OffshoreWindPower: 1, OnshoreWindPower: 2, SolarPower: 0, ProductionLt100MW: 1, ProductionGe100MW: 2,
    Exchange_Sum: 0, CO2Emission: 10, Minutes1UTC: new Date().toISOString().slice(0, 19),
  }
  t.mock.method(globalThis, 'fetch', async () => Response.json({ records: [
    { ...row, SolarPower: null }, { ...row, Minutes1UTC: '2010-01-01T12:00:00' },
  ] }))
  await assert.rejects(fetchEnergyData(), /no recent complete/)
})

test('road feeds distinguish hidden and suspended points, partial failure and total outage', async (t) => {
  const point = (properties) => ({ properties, geometry: { type: 'Point', coordinates: [500000, 6200000] } })
  let outage = false
  const mock = t.mock.method(globalThis, 'fetch', async (url) => {
    if (outage || url.includes('current-queue.')) return new Response(null, { status: 503 })
    return Response.json({ features: url.includes('current-roadwork.')
      ? [point({ visible: true, featureId: 'live' }), point({ visible: false }), point({ suspended: true }),
        point({ suspended: 'true' }), point({ future: true }), { geometry: null }] : [] })
  })
  const { GET } = await import('../app/api/roadtraffic/route.ts')
  const [response] = await Promise.all([GET(), GET()])
  assert.equal(mock.mock.callCount(), 9)
  const { data } = await response.json()
  assert.deepEqual(data.unavailableCategories, ['queue'])
  assert.equal(data.partial, true)
  assert.equal(data.features.length, 1)
  assert.equal(data.features[0].properties.featureId, 'live')
  assert.equal(data.features[0].geometry.coordinates[0], 9)
  outage = true
  const failed = await (await import('../app/api/roadtraffic/route.ts?outage')).GET()
  assert.equal(failed.status, 502)
  assert.equal((await failed.json()).data, null)
})

test('one failed HAFAS product request keeps available positions and identifies incomplete coverage', async (t) => {
  t.mock.method(globalThis, 'fetch', async (_, init) => {
    if (JSON.parse(init.body).svcReqL[0].req.jnyFltrL[0].value !== 31) return new Response(null, { status: 503 })
    return snapshot({ common: { prodL: [{ cls: 8, name: 'Togbus 123' }] },
      jnyL: [{ jid: '1', prodX: 0, pos: { x: 10000000, y: 56000000 } }] })
  })
  const data = await fetchVehiclePositions()
  assert.equal(data.vehicles[0].type, 'bus')
  assert.equal(data.partial, true)
  assert.equal(data.railAvailable, true)
  assert.equal(data.roadAvailable, false)
})

test('the vehicle route keeps class 512 ferries when both land feeds fail', async t => {
  const { GET } = await import('../app/api/transport/vehicles/route.ts?ferries')
  const products = []
  t.mock.method(console, 'error', () => {})
  t.mock.method(globalThis, 'fetch', async (_, init) => {
    const { req } = JSON.parse(init.body).svcReqL[0]
    const product = req.jnyFltrL[0].value
    products.push(product)
    if (product !== 512) return new Response(null, { status: 503 })
    return snapshot({ common: { prodL: [{ cls: 512, name: 'Hjortøboen' }] },
      jnyL: [{ jid: 'water', prodX: 0, dirTxt: 'Svendborg', pos: { x: 10530090, y: 54996221 } }] })
  })
  const response = await GET(new Request('http://localhost/api/transport/vehicles'))
  assert.deepEqual(products.sort((a, b) => a - b), [31, 480, 512])
  assert.equal(response.status, 200)
  const { data } = await response.json()
  assert.deepEqual(data.vehicles.map(v => [v.jid, v.type, v.lon, v.lat]), [['water', 'ferry', 10.53009, 54.996221]])
  assert.equal(data.partial, true)
  assert.equal(data.railAvailable, false)
  assert.equal(data.roadAvailable, false)
})

test('the ship route rejects invalid and out-of-range hours', async () => {
  const { GET } = await import('../app/api/ships/route.ts')
  for (const query of ['', '?hour=', '?hour=-1', '?hour=24', '?hour=000', '?hour=1.5', '?hour=..%2F00']) {
    const response = await GET(new Request('http://localhost/api/ships' + query))
    assert.equal(response.status, 400, query)
  }
})

test('current rail and general service messages are merged once, excluding future notices', async (t) => {
  t.mock.method(Date, 'now', () => Date.parse('2026-07-14T22:30:00Z'))
  t.mock.method(globalThis, 'fetch', async (_, init) => {
    const rail = JSON.parse(init.body).svcReqL[0].req.himFltrL.length > 0
    const common = { hid: '1', comp: 'Movia Bus', head: 'Bus 55', prod: 40 }
    return snapshot({ msgL: rail ? [common, { hid: '2', prod: 16, head: 'S', sDate: '20260715', sTime: '001000' }]
      : [common, { hid: '3', head: 'Later', sDate: '20260715', sTime: '010000' }] })
  })
  const data = await fetchDisruptions()
  assert.deepEqual(data.disruptions.map((m) => m.type), ['stog', 'bus'])
})

test('journey delays include the HAFAS day offset at midnight', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => snapshot({
    common: { locL: [{ name: 'Kolding', crd: { x: 10000000, y: 56000000 } }] },
    journey: { stopL: [{ locX: 0, dTimeS: '235900', dTimeR: '01000200' }] },
  }))
  assert.equal((await fetchJourney('1')).stops[0].delayMin, 3)
})

test('ADS-B uses a supported radius, excludes old positions and tolerates route lookup failure', async (t) => {
  const { fetchLiveAircraft } = await import('../lib/api/adsb.ts')
  const a = { hex: '123abc', lat: 55, lon: 10, flight: 'SAS123', alt_baro: 16000, gs: 320, track: 0, seen_pos: 5 }
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.includes('adsbdb.com')) return new Response(null, { status: 503 })
    assert.match(url, /dist\/250$/)
    return Response.json({ now: Date.now(), ac: [a, { ...a, seen_pos: 65 }, { ...a, alt_baro: 'ground' }] })
  })
  const { aircraft } = await fetchLiveAircraft()
  assert.equal(aircraft.length, 1)
  assert.equal(aircraft[0].route, null)
})

test('CPH early arrival stays on time even when its upstream flag is true', async (t) => {
  const { fetchCphBoard } = await import('../lib/api/cph.ts')
  t.mock.method(globalThis, 'fetch', async () => Response.json([{
    Delayed: true, ScheduledDateTime: '2026-12-21T20:55:00+01:00', ExpectedDateTime: '2026-12-21T20:53:44+01:00',
  }]))
  assert.equal((await fetchCphBoard('A'))[0].delayed, false)
})

test('market quote uses the prior session, flags a partial feed, and never inserts zero on failure', async t => {
  const { fetchDanishStocks } = await import('../lib/api/stocks.ts')
  const quote = { regularMarketPrice: 190, previousClose: 200, chartPreviousClose: 170, regularMarketTime: 1728494400 }
  t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(new URL(url).searchParams.get('range'), '1d')
    return Response.json({ chart: { result: [{ meta: url.includes('OMXC25') ? quote : {} }] } })
  })
  const { partial, stocks } = await fetchDanishStocks()
  assert.equal(partial, true)
  assert.equal(stocks.length, 1)
  assert.equal(stocks[0].changePercent, -5)
  assert.equal(Date.parse(stocks[0].asOf), quote.regularMarketTime * 1000)
})

test('city forecasts share a batch and keep good cities if one source times out', async t => {
  const { GET } = await import('../app/api/forecast/route.ts')
  const { CITIES } = await import('../lib/forecast.ts')
  const now = new Date().toISOString()
  const upstream = t.mock.method(globalThis, 'fetch', async url => {
    if (new URL(url).searchParams.get('lat') === String(CITIES[0].lat)) throw new Error('timeout')
    return Response.json({ properties: {
      meta: { updated_at: now }, timeseries: [{ time: now, data: { instant: { details: { air_temperature: 0 } } } }],
    } })
  })
  const results = await Promise.all([GET(), GET()])
  assert.equal(upstream.mock.callCount(), CITIES.length)
  const { data, partial } = await results[0].json()
  assert.equal(data.length, CITIES.length - 1)
  assert.equal(partial, true)
  assert.equal(data[0].hours[0].temperature, 0)
  assert.equal(data[0].hours[0].wind, null)
})

test('invalid vehicle viewports are rejected before contacting Rejseplanen', async t => {
  const { GET } = await import('../app/api/transport/vehicles/route.ts')
  const upstream = t.mock.method(globalThis, 'fetch', async () => snapshot({}))
  for (const bounds of [
    'minLon=10',
    'minLon=&maxLon=12&minLat=55&maxLat=56',
    'minLon=12&maxLon=10&minLat=55&maxLat=56',
    'minLon=10&maxLon=12&minLat=55&maxLat=55',
    'minLon=10&maxLon=12&minLat=55&maxLat=91',
  ]) {
    const response = await GET(new Request('http://localhost/api/transport/vehicles?' + bounds))
    assert.equal(response.status, 400, bounds)
    assert.equal((await response.json()).data, null)
  }
  assert.equal(upstream.mock.callCount(), 0)
})

test('the vehicle route shares a viewport in flight, isolates nearby views and retries after a total outage', async t => {
  const { GET } = await import('../app/api/transport/vehicles/route.ts?cache')
  const read = min => GET(new Request('http://localhost/api/transport/vehicles?minLon=' + min +
    '&maxLon=12&minLat=55&maxLat=56'))
  let outage = false
  t.mock.method(console, 'error', () => {})
  const upstream = t.mock.method(globalThis, 'fetch', async (_, init) => {
    if (outage) return new Response(null, { status: 503 })
    const req = JSON.parse(init.body).svcReqL[0].req
    const x = req.rect.llCrd.x + 100000
    return snapshot({ common: { prodL: [{ cls: 4, name: 'Regional' }] },
      jnyL: [{ jid: '1', prodX: 0, pos: { x, y: 55500000 } }] })
  })
  const [a, b, other] = await Promise.all([read('10'), read('10.00'), read('11')])
  // Rail, buses and ferries for each of the two views.
  assert.equal(upstream.mock.callCount(), 6)
  const first = await a.json()
  assert.deepEqual(await b.json(), first)
  assert.deepEqual(first.data.vehicles.map(v => v.lon), [10.1])
  assert.deepEqual((await other.json()).data.vehicles.map(v => v.lon), [11.1])
  outage = true
  const failed = await read('9')
  assert.equal(failed.status, 502)
  assert.equal((await failed.json()).data, null)
  outage = false
  const recovered = await read('9')
  assert.equal(recovered.status, 200)
  assert.equal((await recovered.json()).data.partial, false)
})

test('DMI warnings survive an observation outage and expire independently of station data', async t => {
  const { GET } = await import('../app/api/weather/route.ts')
  const checkedAt = '2026-12-21T21:15:00.000Z'
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(checkedAt) })
  t.mock.method(console, 'error', () => {})
  let warningsAvailable = true
  t.mock.method(globalThis, 'fetch', async url => {
    if (warningsAvailable && url.includes('WarningOverview')) {
      return Response.json({ warnings: [{ warningTitle: 'Storm', category: 3 }] })
    }
    return new Response(null, { status: 503 })
  })
  const first = await GET()
  assert.equal(first.status, 200)
  const { data } = await first.json()
  assert.equal(data.partial, true)
  assert.equal(data.stationsAvailable, false)
  assert.equal(data.warningsAvailable, true)
  assert.equal(data.warnings[0].event, 'Storm')
  assert.equal(data.warningsCheckedAt, checkedAt)
  warningsAvailable = false
  t.mock.timers.tick(60_000)
  const cached = await (await GET()).json()
  assert.equal(cached.data.warningsCheckedAt, checkedAt)
  t.mock.timers.tick(61_000)
  const failed = await GET()
  assert.equal(failed.status, 502)
  assert.equal((await failed.json()).data, null)
})

test('a total MET outage returns 502 without caching the empty batch for the next visitor', async t => {
  const { GET } = await import('../app/api/forecast/route.ts?recovery')
  const { CITIES } = await import('../lib/forecast.ts')
  let outage = true
  const time = new Date().toISOString()
  t.mock.method(globalThis, 'fetch', async () => {
    if (outage) return new Response(null, { status: 503 })
    return Response.json({ properties: {
      meta: { updated_at: time }, timeseries: [{ time, data: { instant: { details: { air_temperature: 7 } } } }],
    } })
  })
  const failed = await GET()
  assert.equal(failed.status, 502)
  assert.deepEqual((await failed.json()).data, [])
  outage = false
  const recovered = await GET()
  assert.equal(recovered.status, 200)
  const { data, partial } = await recovered.json()
  assert.equal(partial, false)
  assert.deepEqual(data.map(x => x.city), CITIES.map(c => c.name))
})

test('a price request crossing Danish midnight resolves the new day before returning', async t => {
  const { GET } = await import('../app/api/prices/route.ts')
  let now = Date.parse('2026-12-21T22:59:59.950Z')
  t.mock.method(Date, 'now', () => now)
  const days = []
  t.mock.method(globalThis, 'fetch', async url => {
    const day = url.searchParams.get('start')
    days.push(day)
    now += 100
    const record = day === '2026-12-21'
      ? spot('2026-12-21T22:45:00', 'DK1', 123)
      : spot('2026-12-21T23:00:00', 'DK1', 456)
    return Response.json({ records: [record] })
  })
  const response = await GET()
  assert.equal(response.status, 200)
  const { data } = await response.json()
  assert.equal(data.current.hourDK, '2026-12-22T00:00:00')
  assert.equal(data.current.dk1, 45.6)
  assert.deepEqual(days, ['2026-12-21', '2026-12-22'])
})
