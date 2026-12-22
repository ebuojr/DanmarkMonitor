import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'

registerHooks({
  resolve(specifier, context, next) {
    return next(specifier.startsWith('@/') ? new URL('../' + specifier.slice(2) + '.ts', import.meta.url).href : specifier, context)
  },
})

const { fetchDisruptions } = await import('../lib/api/hafas.ts')
const { fetchAarBoard } = await import('../lib/api/aar.ts')
const { fetchBllBoard } = await import('../lib/api/bll.ts')
const { fetchCphBoard } = await import('../lib/api/cph.ts')

test('HAFAS keeps readable text and link captions without rendering markup', async t => {
  const msgL = [
    { hid: '1', head: '<b>Tog</b><br>ved K&oslash;ge', comp: 'DSB&nbsp;&amp; Co.',
      text: 'Spor 1.<br><a href="https://example.org/" title="a > b">L&#230;s mere</a>.<script>hidden</script>' },
    { hid: '2', head: '<br>', text: 'Bus&lt;br&gt;omlagt' },
    { hid: '3', text: '<br/>' },
  ]
  t.mock.method(globalThis, 'fetch', async () => Response.json({ err: 'OK', svcResL: [{ err: 'OK', res: { msgL } }] }))
  const { disruptions } = await fetchDisruptions()
  assert.deepEqual(disruptions.map(d => [d.head, d.text, d.company]), [
    ['Tog ved Køge', 'Spor 1. Læs mere.', 'DSB & Co.'],
    ['Bus omlagt', 'Bus omlagt', ''],
  ])
})

test('Aarhus splits repeated flights on the dated row and rejects stale timetables', async t => {
  t.mock.method(Date, 'now', () => Date.parse('2026-03-28T23:30:00Z'))
  const row = '<tr><td>14:05<span> </span></td><td>København <span>SK1258</span></td><td>SAS</td><td>2</td><td></td></tr>'
  const divider = date => '<tr class="date-info"><td><label>' + date + '</label></td></tr>'
  let body = row + divider('30-03-2026') + row
  t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(new URL(url).searchParams.get('date'), '2026-03-29')
    return new Response('<div id="nav-departures"><table><tbody>' + body + '</tbody></table></div>')
  })
  assert.deepEqual((await fetchAarBoard('D')).map(f => [f.flightNo, f.scheduledDate]), [
    ['SK1258', '2026-03-29'], ['SK1258', '2026-03-30'],
  ])
  body = row
  assert.equal((await fetchAarBoard('D'))[0].scheduledDate, undefined)
  body = row + divider('27-03-2026') + row
  await assert.rejects(fetchAarBoard('D'), /stale/)
})

test('Aarhus never borrows the opposite direction when a tab loses its table', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(
    '<div id="nav-departures"></div><div id="nav-arrivals"><table><tbody></tbody></table></div>'))
  await assert.rejects(fetchAarBoard('D'), /table missing/)
  assert.deepEqual(await fetchAarBoard('A'), [])
})

test('Billund reports unreadable schedules instead of returning null display times', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ Today: [{ ScheduledTime: null }], Tomorrow: [] }))
  await assert.rejects(fetchBllBoard('D'), /scheduled time/)
})

test('Billund uses flight dates and named day buckets over a 25-hour day and hides numeric codes', async t => {
  const CacheTime = '/Date(' + Date.parse('2026-10-24T22:15:00Z') + ')/'
  t.mock.method(globalThis, 'fetch', async () => Response.json({
    CacheTime,
    Today: [{ ScheduledTime: '23:55', EstimatedTime: '00:10', Status: '1', StatusComment: 'Boarding' }],
    Tomorrow: [{ ScheduledTime: '06:00', Status: '1' },
      { ScheduledTime: '07:00', ScheduledDepartureTime: '26-10-2026 0700', Status: 1 }],
  }))
  const flights = await fetchBllBoard('D')
  assert.deepEqual(flights.map(f => [f.scheduledDate, f.status, f.delayed]), [
    ['2026-10-25', 'Boarding', true], ['2026-10-26', '', false], ['2026-10-26', '', false],
  ])
})

test('Copenhagen uses Danish calendar days across midnight and orders both autumn 02:xx hours by instant', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json([
    { Iata: 'last', ScheduledDateTime: '2026-10-25T02:05:00+01:00' },
    { Iata: 'middle', ScheduledDateTime: '2026-10-25T02:50:00+02:00' },
    { Iata: 'first', ScheduledDateTime: '2026-10-24T21:55:00Z', ExpectedDateTime: '2026-10-24T22:10:00Z' },
  ]))
  const flights = await fetchCphBoard('A')
  assert.deepEqual(flights.map(f => f.flightNo), ['first', 'middle', 'last'])
  assert.equal(flights[0].scheduledDate, '2026-10-24')
  assert.equal(flights[0].expectedDate, '2026-10-25')
  assert.equal(flights[0].delayed, true)
})

test('Copenhagen terminal labels appear once, including when a source supplies only the number', async t => {
  const rows = [' Terminal 3 ', '2', ' ', null].map((Terminal, i) => ({
    Iata: 'SK12' + i, ScheduledDateTime: '2026-12-21T23:05:00+01:00', Terminal,
  }))
  t.mock.method(globalThis, 'fetch', async () => Response.json(rows))
  const flights = await fetchCphBoard('D')
  assert.deepEqual(flights.map(f => f.terminal), ['Terminal 3', 'Terminal 2', undefined, undefined])
})
