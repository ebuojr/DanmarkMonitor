import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'next/server') return next('next/server.js', context)
    return next(specifier.startsWith('@/') ? new URL('../' + specifier.slice(2) + '.ts', import.meta.url).href : specifier, context)
  },
})

const { AIRPORTS, scheduledRoute, matchBoardFlight, currentFlights } = await import('../lib/flightNavigation.ts')
const { boardKey, expectedDay, gateLabel, localTime } = await import('../lib/boardDisplay.ts')
const { connectionLine } = await import('../lib/map/itinerary.ts')
const { isDelayed } = await import('../lib/api/board-time.ts')
const { fetchBllBoard } = await import('../lib/api/bll.ts')
const { fetchAarBoard } = await import('../lib/api/aar.ts')
const { fetchCphBoard } = await import('../lib/api/cph.ts')

const now = Date.parse('2026-12-21T21:40:00Z')
const arrival = {
  airport: 'BLL', direction: 'A',
  flight: {
    flightNo: 'SK1289', otherIata: 'CPH', city: 'Copenhagen', scheduledDate: '2026-12-21',
    scheduled: '23:05', expected: '23:05', status: '', delayed: false, airline: 'SAS',
  },
}
const plane = { id: '123abc', callsign: 'SAS1289', lat: 55.8, lon: 10.1, route: null }
const live = (aircraft = [plane], at = now) => ({ aircraft, updatedAt: new Date(at).toISOString() })
const row = changes => ({ ...arrival, flight: { ...arrival.flight, ...changes } })
const route = (from, to) => ({ origin: { iata: from }, destination: { iata: to } })

test('focus stays on a unique board occurrence through gate and estimate changes', () => {
  const key = boardKey(arrival)
  assert.equal(boardKey(row({ expected: '23:15', gate: 'A4', status: 'Delayed' })), key)
  assert.notEqual(boardKey(row({ scheduledDate: '2026-12-22' })), key)
  assert.notEqual(boardKey({ ...arrival, direction: 'D' }), key)
  assert.notEqual(boardKey({ ...arrival, airport: 'AAR' }), key)
  assert.equal(gateLabel(arrival), 'Gate')
  assert.equal(gateLabel({ airport: 'AAR', direction: 'A' }), 'Bagage')
  assert.equal(gateLabel({ airport: 'AAR', direction: 'D' }), 'Gate')
})

test('the board and detail card use Copenhagen time and label overnight changes in either direction', () => {
  assert.equal(localTime('6.05'), '06:05')
  assert.equal(localTime('2026-12-21T23:10:00Z'), '00:10')
  assert.equal(localTime('2026-06-21T23:10:00'), '23:10')
  assert.equal(expectedDay(row({ expected: '00:10' }).flight), '22. dec.')
  assert.equal(expectedDay(row({ scheduled: '00:10', expected: '23:55' }).flight), '20. dec.')
  assert.equal(isDelayed('00:10', '23:55'), false)
  assert.equal(isDelayed('23:55', '00:10'), true)
  assert.equal(expectedDay(row({ expected: '23:08' }).flight), '')
})

test('snapshot expiry and individual observation expiry agree across the map, search and board', () => {
  const snapshot = live([plane, { ...plane, id: 'expired', positionAt: now - 60_001 }])
  assert.deepEqual(currentFlights(snapshot, now).aircraft, [plane])
  assert.equal(snapshot.aircraft.length, 2)
  assert.equal(currentFlights(snapshot, now + 60_001), null)
  assert.equal(currentFlights(live([plane], now + 10_001), now), null)
  assert.equal(currentFlights(null, now), null)
  assert.equal(currentFlights(snapshot, 0), null)
  const valid = live([{ ...plane, positionAt: now - 60_000 }])
  assert.equal(currentFlights(valid, now), valid)
})

test('planned map lines preserve the selected endpoints and never require a position estimate', () => {
  const { origin, destination } = scheduledRoute({ ...arrival, direction: 'D', flight: row({ otherIata: 'AMS' }).flight })
  const line = connectionLine(origin, destination)
  assert.deepEqual(line[0], [AIRPORTS.BLL.lon, AIRPORTS.BLL.lat])
  assert.deepEqual(line.at(-1), [destination.lon, destination.lat])
  assert.ok(line.length > 2)
  assert.ok(line.every(([lon, lat]) => lon >= destination.lon && lon <= origin.lon && lat >= destination.lat && lat <= origin.lat))
  const overlapping = connectionLine(origin, origin)
  assert.ok(overlapping.flat().every(Number.isFinite))
  const transatlantic = connectionLine(origin, { lon: -74, lat: 41 })
  assert.ok(transatlantic.some(([, lat]) => lat > origin.lat))
})

test('Billund keeps the opposite code, exact airport directory entries and unique row aliases', async t => {
  const bll = { Code: 'BLL', Name: 'Billund' }
  const flight = {
    ArrivalAirport: bll, DepartureAirport: { Code: null, Name: 'Amsterdam' },
    AdministratingFlightCode: { Code: 'KL1301', Airline: { Name: 'KLM' } },
    OtherFlightCodes: [{ Code: 'KL1301' }, { Code: 'AF123' }],
    Flights: [{ FlightCode: 'AF123' }, { FlightCode: 'DL456' }],
    ScheduledTime: '22:50', ScheduledDepartureTime: '21-12-2026 2250',
  }
  t.mock.method(globalThis, 'fetch', async url => Response.json({
    Today: url.includes('ArrivalFlightsData') ? [flight] :
      [{ Code: 'tia', Name: 'Tirana' }, { Name: 'London LGW' }, { Name: 'London LHR' }, { Name: 'London' }]
        .map(ArrivalAirport => ({ ...flight, DepartureAirport: bll, ArrivalAirport })),
    Tomorrow: [],
  }))
  const [inbound] = await fetchBllBoard('A')
  const selection = { ...arrival, flight: inbound }
  assert.equal(inbound.otherIata, 'AMS')
  assert.deepEqual(inbound.flightAliases, ['AF123', 'DL456'])
  assert.deepEqual((await fetchBllBoard('D')).map(f => f.otherIata), ['TIA', 'LGW', 'LHR', undefined])
  const aircraft = { ...plane, callsign: 'AFR123', lon: 8.7 }
  assert.equal(matchBoardFlight(selection, live([aircraft]), now), aircraft)
  assert.equal(scheduledRoute(selection).origin.lon, 4.7639)
})

test('Aarhus uses its own exact labels and Copenhagen uses IataDestination even with ambiguous city text', async t => {
  t.mock.method(globalThis, 'fetch', async url => url.includes('aar.dk') ? new Response(
    '<div id="nav-departures"><table><tbody><tr><td>12:34<span></span></td><td>København <span>SK1246</span></td><td>SAS</td><td></td><td></td></tr></tbody></table></div>'
  ) : Response.json([{ Iata: 'BA818', DestinationName: 'London', IataDestination: 'LHR', ScheduledDateTime: '2026-12-21T22:40:00+01:00' }]))
  assert.equal((await fetchAarBoard('D'))[0].otherIata, 'CPH')
  const [flight] = await fetchCphBoard('A')
  assert.equal(flight.otherIata, 'LHR')
  assert.equal(scheduledRoute({ airport: 'CPH', direction: 'A', flight }).origin.lon, -0.4599)
})

test('scheduled endpoints follow board direction and never come from arbitrary city text', () => {
  assert.deepEqual(scheduledRoute(arrival), { origin: AIRPORTS.CPH, destination: AIRPORTS.BLL })
  assert.deepEqual(scheduledRoute({ ...arrival, direction: 'D' }), { origin: AIRPORTS.BLL, destination: AIRPORTS.CPH })
  for (const otherIata of [undefined, 'BLL', 'XYZ', 'constructor', 'LON']) {
    assert.equal(scheduledRoute(row({ otherIata })), null)
  }
})

test('operator and complete number must agree, even on exactly the right route', () => {
  for (const [flightNo, callsign] of [
    ['SK 0123', 'sas123 '], ['W43211', 'WMT3211'], ['D83534', 'NSZ3534'],
    ['6I010', 'MMD10'], ['KL1301', 'KLM1301'], ['EJU123', 'EJU123'], ['DK447', 'VKG447'],
  ]) {
    const aircraft = { ...plane, callsign, route: route('CPH', 'BLL') }
    assert.equal(matchBoardFlight(row({ flightNo }), live([aircraft]), now), aircraft)
  }
  for (const callsign of ['KLM1289', 'SAS128', 'SAS1289X', 'SAS12EF', '1289', '']) {
    assert.equal(matchBoardFlight(arrival, live([{ ...plane, callsign, route: route('CPH', 'BLL') }]), now), null)
  }
})

test('conflicting route, wrong direction, distant or ambiguous positions cannot select an aircraft', () => {
  for (const changes of [
    { routeMismatch: true }, { route: route('BLL', 'CPH') }, { route: route('AMS', 'BLL') },
    { route: route('CPH', 'AAR') }, { lat: 58.2 }, { lon: NaN }, { callsignIsFallback: true },
  ]) assert.equal(matchBoardFlight(arrival, live([{ ...plane, ...changes }]), now), null)
  assert.equal(matchBoardFlight(arrival, live([plane, { ...plane, id: 'def456' }]), now), null)
  assert.equal(matchBoardFlight({ ...arrival, direction: 'D' }, live(), now), null)
  assert.equal(matchBoardFlight({ ...row({ scheduled: '22:10', expected: '22:10' }), direction: 'D' }, live(), now), plane)
})

test('no match for missing, stale or future data, cancelled or completed rows and unknown dates', () => {
  for (const data of [undefined, null, live([]), live([plane], now - 61_000), live([plane], now + 11_000),
    live([{ ...plane, positionAt: now - 61_000 }])]) {
    assert.equal(matchBoardFlight(arrival, data, now), null)
  }
  for (const status of ['Aflyst', 'Cancelled', 'Landed 22:34', 'Baggage', 'Diverted']) {
    assert.equal(matchBoardFlight(row({ status }), live(), now), null)
  }
  for (const scheduledDate of [undefined, '2026-12-20', '2026-12-22', 'broken']) {
    assert.equal(matchBoardFlight(row({ scheduledDate }), live(), now), null)
  }
})

test('midnight delays and early arrivals resolve to the adjacent Danish day, even on a DST weekend', () => {
  const at = Date.parse('2026-10-25T22:55:00Z')
  const match = fields => matchBoardFlight(row(fields), live([plane], at), at)
  assert.equal(match({ scheduledDate: '2026-10-25', scheduled: '23:45', expected: '0.15' }), plane)
  assert.equal(match({ scheduledDate: '2026-10-26', scheduled: '00:20', expected: '23:59' }), plane)
  assert.equal(match({ scheduledDate: '2026-10-26', scheduled: '23:45', expected: '00:15' }), null)
})

test('use explicit ISO offsets at the autumn fold and refuse ambiguous or nonexistent regional times', () => {
  const at = Date.parse('2026-10-25T01:20:00Z')
  const match = time => matchBoardFlight(row({
    scheduledDate: '2026-10-25', scheduled: time, expected: time,
  }), live([plane], at), at)
  assert.equal(match('2026-10-25T02:25:00+01:00'), plane)
  assert.equal(match('2026-10-25T02:25:00+02:00'), null)
  assert.equal(match('02:25'), null)
  const spring = Date.parse('2026-03-29T01:20:00Z')
  assert.equal(matchBoardFlight(row({
    scheduledDate: '2026-03-29', scheduled: '02:25', expected: '02:25',
  }), live([plane], spring), spring), null)
})

test('aircraft adapter preserves observation age and excludes stale reports and registration-only display matches', async t => {
  // Keep this fixture's feed cache separate from the API integration below.
  const { fetchLiveAircraft } = await import('../lib/api/adsb.ts?registration')
  const base = { lat: 55.8, lon: 10.1, alt_baro: 16000, gs: 320, track: 0, seen_pos: 5 }
  t.mock.method(Date, 'now', () => now)
  t.mock.method(globalThis, 'fetch', async () => Response.json({ now, ac: [
    { ...base, hex: '123abc', r: 'SAS1289' },
    { ...base, hex: '123def', seen_pos: 61 },
    { ...base, hex: '123456', seen_pos: -5 },
  ] }))
  const data = await fetchLiveAircraft()
  assert.equal(data.aircraft.length, 1)
  assert.equal(data.aircraft[0].positionAt, now - 5000)
  assert.equal(data.aircraft[0].callsignIsFallback, true)
  assert.equal(matchBoardFlight(arrival, data, now), null)
})

test('Billund and ADS-B API responses locate only today’s occurrence and withdraw tracking after landing', async t => {
  const { GET: airport } = await import('../app/api/airport/route.ts')
  const { GET: flights } = await import('../app/api/flights/route.ts')
  const at = Date.parse('2026-12-21T22:18:00Z')
  t.mock.method(Date, 'now', () => at)
  let landed = false
  const inbound = {
    DepartureAirport: { Code: null, Name: 'Copenhagen' },
    ArrivalAirport: { Code: 'BLL', Name: 'Billund' },
    AdministratingFlightCode: { Code: 'SK1289', Airline: { Name: 'SAS' } },
    ScheduledTime: '23:55',
  }
  t.mock.method(globalThis, 'fetch', async url => {
    if (url.endsWith('/ArrivalFlightsData')) return Response.json({
      CacheTime: '/Date(' + at + ')/',
      Today: [{ ...inbound, StatusComment: landed ? 'Landed' : '' }],
      Tomorrow: [inbound],
    })
    if (url.includes('api.adsb.lol/')) return Response.json({ now: at, ac: [{
      hex: '123abc', flight: 'SAS1289 ', lat: 55.8, lon: 10.1, alt_baro: 16000, gs: 320, track: 270, seen_pos: 5,
    }] })
    if (url.endsWith('/callsign/SAS1289')) return Response.json({ response: { flightroute: {
      origin: { iata_code: 'CPH', latitude: AIRPORTS.CPH.lat, longitude: AIRPORTS.CPH.lon },
      destination: { iata_code: 'BLL', latitude: AIRPORTS.BLL.lat, longitude: AIRPORTS.BLL.lon },
    } } })
    throw new Error('Unexpected request: ' + url)
  })
  const board = async () => {
    const response = await airport(new Request('http://localhost/api/airport?code=BLL&direction=A'))
    assert.equal(response.status, 200)
    const { data } = await response.json()
    return data.flights.map(flight => ({ airport: data.airport, direction: data.direction, flight }))
  }
  const [today, tomorrow] = await board()
  const snapshot = (await (await flights()).json()).data
  const live = currentFlights(snapshot, at)
  assert.deepEqual(scheduledRoute(today), { origin: AIRPORTS.CPH, destination: AIRPORTS.BLL })
  const match = matchBoardFlight(today, live, at)
  assert.equal(match?.callsign, 'SAS1289')
  assert.equal(match.route.destination.iata, 'BLL')
  assert.equal(matchBoardFlight(tomorrow, live, at), null)
  assert.equal(matchBoardFlight(today, live, at + 56_000), null)
  landed = true
  const [updated] = await board()
  assert.equal(boardKey(updated), boardKey(today))
  assert.equal(matchBoardFlight(updated, live, at), null)
  assert.deepEqual(scheduledRoute(updated), scheduledRoute(today))
})

test('airport API rejects unknown codes and directions locally and can recover from a broken board', async t => {
  const { GET } = await import('../app/api/airport/route.ts')
  const board = query => GET(new Request('http://localhost/api/airport?' + query))
  let ready = false
  const requests = t.mock.method(globalThis, 'fetch', async () =>
    Response.json(ready ? { Today: [], Tomorrow: [] } : { Today: [{ ScheduledTime: null }], Tomorrow: [] }))
  t.mock.method(console, 'error', () => {})
  for (const query of ['code=XXX', 'code=constructor', 'code=BLL&direction=X']) {
    assert.equal((await board(query)).status, 400)
  }
  assert.equal(requests.mock.callCount(), 0)
  const failed = await board('code=BLL&direction=D')
  assert.equal(failed.status, 502)
  assert.equal((await failed.json()).data, null)
  ready = true
  const recovered = await board('code=BLL&direction=D')
  assert.equal(recovered.status, 200)
  assert.deepEqual((await recovered.json()).data.flights, [])
})
