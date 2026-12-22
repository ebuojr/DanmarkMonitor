import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'next/server') return next('next/server.js', context)
    return next(specifier.startsWith('@/') ? new URL('../' + specifier.slice(2) + '.ts', import.meta.url).href : specifier, context)
  },
})
const { fetchAalBoard } = await import('../lib/api/aal.ts')
const { fetchEbjBoard } = await import('../lib/api/ebj.ts')
const { fetchSgdBoard } = await import('../lib/api/sgd.ts')
const { gateLabel } = await import('../lib/boardDisplay.ts')
const { AIRPORTS, matchBoardFlight, scheduledRoute } = await import('../lib/flightNavigation.ts')
const { flightStatus } = await import('../lib/i18n/source.ts')
const { GET } = await import('../app/api/airport/route.ts')

const now = Date.parse('2026-12-22T13:40:00Z')
const respond = (t, body, at = now) => {
  const urls = []
  t.mock.method(Date, 'now', () => at)
  t.mock.method(globalThis, 'fetch', async url => { urls.push(String(url)); return new Response(typeof body === 'string' ? body : JSON.stringify(body)) })
  return urls
}

test('Aalborg reads both directions, starts an hour back and names gates and halls', async t => {
  const common = { flightNumber: 'SK1214', date: '2026-12-22', operator: 'SAS' }
  const urls = respond(t, { results: [{
    ...common, destination: 'København', origin: 'Vagar ', gate: 'Hall 2', status: 'Forsinket',
    plannedTimeDeparture: '14:35', estimatedTimeDeparture: '14:45', plannedTimeArrival: '23:50', estimatedTimeArrival: '',
  }] })
  const [out] = await fetchAalBoard('D')
  assert.deepEqual([out.otherIata, out.scheduled, out.expected, out.delayed, out.gate], ['CPH', '14:35', '14:45', true, '2'])
  const [home] = await fetchAalBoard('A')
  assert.deepEqual([home.city, home.otherIata, home.expected, home.delayed], ['Vágar', 'FAE', '23:50', false])
  assert.deepEqual(urls, ['afgange', 'ankomster'].map(path => `https://aal.dk/json/${path}?start=2026-12-22T13:00&hours=24`))
  assert.deepEqual(['A', 'D'].map(direction => gateLabel({ airport: 'AAL', direction }, 'en')), ['Hall', 'Gate'])
  assert.deepEqual([flightStatus('Lettet', 'en'), flightStatus('Tidlig', 'en')], ['Departed', 'Early'])
})

test('Aalborg accepts an empty board, but not an unreadable one', async t => {
  respond(t, { results: [] })
  assert.deepEqual(await fetchAalBoard('D'), [])
  respond(t, { message: 'down' })
  await assert.rejects(fetchAalBoard('D'), /Invalid/)
  respond(t, { results: [{ date: '2026-12-22', plannedTimeDeparture: null }] })
  await assert.rejects(fetchAalBoard('D'), /Unreadable/)
})

const esbjerg = (rows, { head = 'Til', updated = '2026-12-22 14:36:00' } = {}) => {
  const table = `<table class='eawidget'><tr><th>${head}</th><th>Flight no.</th></tr>${rows}<tr><td colspan='5'><span>Updated: ${updated} CET [cached]</span></div></td></tr></table>`
  return table + table
}
const day = date => `<td colspan=5><b>${date}</b></td>`
const helicopter = "<tr><td>Skjold <span class='via'>(via Gorm C)</span></td><td>BBX610</td><td class='bg bold'>23:50</td><td class='bold'>00:20</td><td>Delayed</td></tr>"

test('Esbjerg follows the loose date cells and reads the repeated table once', async t => {
  respond(t, esbjerg(day('20-12-2026') + helicopter + day('22-12-2026') + helicopter + day('23-12-2026') + helicopter))
  const flights = await fetchEbjBoard('D')
  assert.deepEqual(flights.map(f => f.scheduledDate), ['2026-12-22', '2026-12-23'])
  assert.deepEqual([flights[0].city, flights[0].flightNo, flights[0].delayed, flights[0].otherIata],
    ['Skjold (via Gorm C)', 'BBX610', true, undefined])
})

test('Esbjerg rejects the wrong direction, old copies and changed rows', async t => {
  respond(t, esbjerg(day('22-12-2026') + helicopter))
  await assert.rejects(fetchEbjBoard('A'), /table missing/)
  respond(t, esbjerg('', { updated: '2026-12-22 05:00:00' }))
  await assert.rejects(fetchEbjBoard('D'), /Stale/)
  respond(t, esbjerg('<tr><td>10:00</td><td>Vestas</td></tr>'))
  await assert.rejects(fetchEbjBoard('D'), /Unreadable/)
  respond(t, esbjerg(''))
  assert.deepEqual(await fetchEbjBoard('D'), [])
})

const cells = (date, label, no) => `<div class="flightinfo__table__list__item"><div class="flightinfo__table__cell date today"><span>Idag </span>
  tirsdag&nbsp;${date}</div><div class="flightinfo__table__cell time "><span class="time-old">16:00</span><span class="time-new">16:25</span></div>
  <div class="flightinfo__table__cell dest"><span>${label}: </span>København<br><span>Fly: </span><span>${no}</span></div>
  <div class="flightinfo__table__cell firm">Alsie Express</div><div class="flightinfo__table__cell status good"> Landet </div></div>`
const sonderborg = (out, home) => `<div class="flightinfo__table depart-table active">${out}</div><div class="flightinfo__table arrival-table">${home}</div>`

test('Sønderborg keeps the directions apart and drops earlier days', async t => {
  respond(t, sonderborg(
    cells('21.&nbsp;dec&nbsp;2026', 'Til', '6I101') + cells('22.&nbsp;dec&nbsp;2026', 'Til', '6I105'), cells('1.&nbsp;maj&nbsp;2027', 'Fra', '6I106')))
  const [out, ...rest] = await fetchSgdBoard('D')
  assert.equal(rest.length, 0)
  assert.deepEqual([out.flightNo, out.scheduledDate, out.scheduled, out.expected, out.delayed, out.otherIata, out.airline, out.status],
    ['6I105', '2026-12-22', '16:00', '16:25', true, 'CPH', 'Alsie Express', 'Landet'])
  assert.deepEqual((await fetchSgdBoard('A')).map(f => [f.flightNo, f.scheduledDate]), [['6I106', '2027-05-01']])
})

test('Sønderborg rejects missing tables, old boards and unreadable rows', async t => {
  respond(t, '<main></main>')
  await assert.rejects(fetchSgdBoard('D'), /missing/)
  respond(t, sonderborg(cells('1.&nbsp;dec&nbsp;2026', 'Til', '6I101'), ''))
  await assert.rejects(fetchSgdBoard('D'), /Stale/)
  assert.deepEqual(await fetchSgdBoard('A'), [])
  respond(t, sonderborg(cells('22.&nbsp;xyz&nbsp;2026', 'Til', '6I101'), ''))
  await assert.rejects(fetchSgdBoard('D'), /Unreadable/)
})

test('the airport service accepts the new codes and refuses others', async t => {
  respond(t, { results: [] })
  assert.equal((await GET(new Request('http://x/?code=AAL&direction=D'))).status, 200)
  for (const code of ['XXX', 'toString', 'constructor']) assert.equal((await GET(new Request('http://x/?code=' + code))).status, 400)
})

async function arrivals(code) {
  const response = await GET(new Request('http://localhost/api/airport?code=' + code + '&direction=A'))
  assert.equal(response.status, 200)
  const { data } = await response.json()
  assert.deepEqual([data.airport, data.direction], [code, 'A'])
  return data.flights.map(flight => ({ airport: data.airport, direction: data.direction, flight }))
}

test('Aalborg tracks a delayed arrival across New Year using the previous Danish day for the query', async t => {
  const at = Date.parse('2026-12-31T23:05:00Z')
  const urls = respond(t, { results: [{
    origin: 'København', flightNumber: 'D83088', date: '2026-12-31',
    plannedTimeArrival: '23:50', estimatedTimeArrival: '00:20', status: 'Forsinket',
  }] }, at)
  const [selection] = await arrivals('AAL')
  assert.equal(new URL(urls[0]).searchParams.get('start'), '2026-12-31T23:00')
  assert.deepEqual(scheduledRoute(selection), { origin: AIRPORTS.CPH, destination: AIRPORTS.AAL })
  const plane = { callsign: 'NSZ3088', lat: 56.9, lon: 10 }
  assert.equal(matchBoardFlight(selection, { aircraft: [plane], updatedAt: new Date(at).toISOString() }, at), plane)
})

test('Sønderborg matches the correct day of a repeated Alsie flight and stops after landing', async t => {
  const at = Date.parse('2026-12-22T15:05:00Z')
  const inbound = day => cells(day + '. dec 2026', 'Fra', '6I106').replace('Landet', 'Forsinket')
  respond(t, sonderborg('', inbound(22) + inbound(23)), at)
  const [today, tomorrow] = await arrivals('SGD')
  const plane = { callsign: 'MMD106', lat: 55.1, lon: 10.2 }
  const live = { aircraft: [plane], updatedAt: new Date(at).toISOString() }
  assert.deepEqual(scheduledRoute(today), { origin: AIRPORTS.CPH, destination: AIRPORTS.SGD })
  assert.equal(matchBoardFlight(today, live, at), plane)
  assert.equal(matchBoardFlight(tomorrow, live, at), null)
  today.flight.status = 'Landet'
  assert.equal(matchBoardFlight(today, live, at), null)
})

test('Esbjerg shows no planned route for offshore rows but resolves Stavanger', async t => {
  const stavanger = helicopter.replace("Skjold <span class='via'>(via Gorm C)</span>", 'Stavanger').replace('BBX610', 'DX123')
  respond(t, esbjerg(day('22-12-2026') + helicopter + stavanger, { head: 'Fra' }))
  const [offshore, scheduled] = await arrivals('EBJ')
  assert.equal(scheduledRoute(offshore), null)
  const route = scheduledRoute(scheduled)
  assert.deepEqual([route.origin.iata, route.destination.iata], ['SVG', 'EBJ'])
})

test('a flight delayed past midnight stays, and yesterday alone is not an error', async t => {
  const night = body => { respond(t, body); t.mock.method(Date, 'now', () => Date.parse('2026-12-22T23:05:00Z')) }
  night(esbjerg(day('22-12-2026') + helicopter, { updated: '2026-12-23 00:01:00' }))
  assert.equal((await fetchEbjBoard('D')).length, 1)
  const late = cells('22.&nbsp;dec&nbsp;2026', 'Til', '6I105')
  night(sonderborg(late.replace('16:00', '23:50').replace('16:25', '00:20'), ''))
  assert.equal((await fetchSgdBoard('D')).length, 1)
  night(sonderborg(late, ''))
  assert.deepEqual(await fetchSgdBoard('D'), [])
})

test('old Aalborg answers are refused', async t => {
  respond(t, { results: [{ date: '2026-12-08', plannedTimeDeparture: '10:00', destination: 'København' }] })
  await assert.rejects(fetchAalBoard('D'), /Stale/)
})

test('an unfamiliar Esbjerg divider clears the date, and changed Sønderborg rows are not an empty board', async t => {
  respond(t, esbjerg(day('22-12-2026') + helicopter + day('onsdag 23-12-2026') + helicopter))
  assert.deepEqual((await fetchEbjBoard('D')).map(f => f.scheduledDate), ['2026-12-22', undefined])
  const row = cells('22.&nbsp;dec&nbsp;2026', 'Til', '6I105')
  respond(t, sonderborg(row.replace('<div class="flightinfo__table__list__item"', '<div  class="flightinfo__table__list__item"'), ''))
  assert.equal((await fetchSgdBoard('D')).length, 1)
  respond(t, sonderborg(row.replace('flightinfo__table__list__item', 'row'), ''))
  await assert.rejects(fetchSgdBoard('D'), /Unreadable/)
})
