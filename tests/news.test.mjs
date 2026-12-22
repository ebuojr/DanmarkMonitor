import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('@/')) {
      return next(new URL('../' + specifier.slice(2) + '.ts', import.meta.url).href, context)
    }
    return next(specifier === 'next/server' ? 'next/server.js' : specifier, context)
  },
})
const { articleKey, parseTeasers, parseWallnot, fetchNews } = await import('../lib/api/wallnot.ts?topics')
const { dayLabel } = await import('../lib/display.ts')

test('teasers are matched across address variants and stripped of markup', () => {
  assert.equal(articleKey('https://www.dr.dk/a/b/?x=1'), articleKey('https://dr.dk/a/b'))
  assert.equal(articleKey('https://politiken.dk/danmark/art11/Old-title'), articleKey('https://politiken.dk/danmark/oekonomi/art11/New'))
  const item = text => '<item><link>https://www.information.dk/a</link><description>' + text + '</description></item>'
  const [[, text]] = parseTeasers(item('&lt;a href=&quot;x&quot;&gt;&lt;img src=&quot;y&quot;&gt;&lt;/a&gt;En stribe om R&amp;#248;dovre og byen'))
  assert.equal(text, 'En stribe om Rødovre og byen')
  assert.equal(parseTeasers(item('<![CDATA[Politikere skal stramme tøjlerne.]]>'))[0][1], 'Politikere skal stramme tøjlerne.')
  assert.deepEqual(parseTeasers(item('Kort')), [])
  assert.ok(parseTeasers(item('ord '.repeat(200)))[0][1].length <= 260)
})

test('topics stay separate, a story appears once and one failed topic is disclosed', async t => {
  const when = new Date(Date.now() - 3_600_000)
  const part = options => new Intl.DateTimeFormat('da-DK', { timeZone: 'Europe/Copenhagen', ...options }).format(when)
  const heading = '<h3>' + part({ day: 'numeric' }).replace('.', '') + '. ' + part({ month: 'long' }) + ' ' + part({ year: 'numeric' }) + '</h3>'
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Copenhagen', hour: '2-digit', minute: '2-digit' }).format(when)
  const row = url => '<p class="article">' + time + ': <span class="art"><a href="' + url + '">Titel</a></span></p>'
  t.mock.method(globalThis, 'fetch', async url => {
    if (url.endsWith('=sport')) return new Response('', { status: 500 })
    if (url.includes('wallnot')) return new Response(heading + row('https://dr.dk/shared') + row('https://dr.dk/' + url.split('=')[1]))
    if (url.includes('indland')) return new Response('<item><link>https://www.dr.dk/indland</link><description>Et resumé som er langt nok.</description></item>')
    throw new Error('offline')
  })
  const { articles, partial } = await fetchNews()
  assert.equal(partial, true)
  assert.equal(articles.filter(a => a.link.endsWith('/shared')).length, 1)
  assert.equal(articles.find(a => a.link.endsWith('/udland')).topic, 'udland')
  assert.equal(articles.find(a => a.link.endsWith('/indland')).summary, 'Et resumé som er langt nok.')
  assert.equal(articles.some(a => a.topic === 'sport'), false)
})

test('days follow the Danish calendar, also when the clocks change', () => {
  assert.equal(dayLabel('2026-12-21T23:30:00Z', '2026-12-22T08:00:00Z'), 'I dag')
  assert.equal(dayLabel('2026-12-21T22:30:00Z', '2026-12-22T08:00:00Z'), 'I går')
  assert.equal(dayLabel('2026-03-28T12:00:00Z', '2026-03-29T21:30:00Z'), 'I går')
  assert.equal(dayLabel('2026-10-24T12:00:00Z', '2026-10-25T22:30:00Z'), 'I går')
  assert.match(dayLabel('2026-12-20T12:00:00Z', '2026-12-22T08:00:00Z'), /^Søndag/)
})

test('Wallnot skips the missing spring hour and preserves both autumn 02:xx hours in feed order', () => {
  const row = (time, id) => '<p class="article">' + time + ': <span class="art"><a href="https://dr.dk/' + id + '">Titel</a></span></p>'
  const spring = '<h3>29. marts 2026</h3>' + row('03:00', 1) + row('02:45', 2) + row('01:59', 3)
  const autumn = '<h3>25. oktober 2026</h3>' + row('02:05', 4) + row('02:55', 5)
  const dates = html => parseWallnot(html, Date.parse('2026-10-25T02:00:00Z')).map(a => a.pubDate)
  assert.deepEqual(dates(spring), ['2026-03-29T01:00:00.000Z', '2026-03-29T00:59:00.000Z'])
  assert.deepEqual(dates(autumn), ['2026-10-25T01:05:00.000Z', '2026-10-25T00:55:00.000Z'])
})

test('headlines and RSS reject encoded unsafe schemes, credentials, local addresses and nonstandard ports', () => {
  const links = [
    'javascript&#58;alert(1)', 'data:text/html,test', '//dr.dk/a', 'http://dr.dk/a',
    'https://dr.dk&#64;example.com/a', 'https://127.0.0.1/a', 'https://news.local/a',
    'https://dr.dk:8443/a', 'https://www.dr.dk/a?x=1&amp;y=2',
  ]
  const html = '<h3>22. december 2026</h3>' + links.map(link =>
    '<p class="article">09:00: <span class="art"><a href="' + link + '">Titel</a></span></p>').join('')
  const xml = links.map(link =>
    '<item><link>' + link + '</link><description>Nyheder fra hele landet.</description></item>').join('')
  const rows = parseWallnot(html, Date.parse('2026-12-22T09:00:00Z'))
  assert.deepEqual(rows.map(a => a.link), ['https://www.dr.dk/a?x=1&y=2'])
  assert.deepEqual(parseTeasers(xml), [['dr.dk/a', 'Nyheder fra hele landet.']])
})

test('the news endpoint shares concurrent requests and returns 502 if all headline sources fail', async t => {
  const { GET } = await import('../app/api/news/route.ts')
  const requests = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requests.push({ url, signal: options.signal })
    return new Response('unavailable', { status: 503 })
  })
  t.mock.method(console, 'error', () => {})
  const responses = await Promise.all([GET(), GET()])
  for (const response of responses) {
    assert.equal(response.status, 502)
    const body = await response.json()
    assert.equal(body.data, null)
    assert.equal(body.stale, false)
  }
  assert.ok(requests.every(r => r.signal instanceof AbortSignal))
  assert.equal(requests.filter(r => r.url.endsWith('=indland')).length, 1)
  assert.ok(requests.some(r => r.url.includes('www.dr.dk/')))
})

test('broken markup is read quickly and wrong attributes or domains never match', () => {
  const bad = ['<'.repeat(400_000), '<item>'.repeat(60_000), '<item><description>'.repeat(30_000), '<item><link>https://dr.dk/a</link><description>' + '&lt;'.repeat(100_000)]
  const started = performance.now()
  for (const text of bad) parseTeasers(text)
  parseWallnot('<h3>22. december 2026</h3>' + '<p class="article">09:00'.repeat(40_000), Date.parse('2026-12-22T09:00:00Z'))
  assert.ok(performance.now() - started < 500)
  const row = '<h3>22. december 2026</h3><p class="article">09:00: <span class="art"><a data-href="https://evil.example/a" href="https://dr.dk/a">Titel</a></span></p>'
  assert.equal(parseWallnot(row, Date.parse('2026-12-22T09:00:00Z'))[0].link, 'https://dr.dk/a')
  assert.notEqual(articleKey('https://notpolitiken.dk/art11/a'), articleKey('https://politiken.dk/art11/a'))
  const [[, text]] = parseTeasers('<item><link>https://dr.dk/a</link><description>' + 'x'.repeat(900) + '</description></item>')
  assert.ok(text.length <= 260)
})
