import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import test from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ts from 'typescript'

registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.includes('/node_modules/')) return next(specifier, context)
    // Exercise the page loaders without a Next request or a persistent data cache.
    // Keep the real feed loaders, including their own in-memory caches.
    if (context.parentURL?.includes('/components/pages/')) {
      if (specifier === 'next/server') return next('data:text/javascript,export async function connection() {}', context)
      if (specifier === 'next/cache') return next('data:text/javascript,export const unstable_cache = load => load', context)
    }
    // Next's own entry points have no extension that Node could resolve.
    if (specifier.startsWith('next/')) return next(specifier + '.js', context)
    if (!specifier.startsWith('@/') && !specifier.startsWith('.')) return next(specifier, context)
    const url = specifier.startsWith('@/')
      ? new URL('../' + specifier.slice(2), import.meta.url)
      : new URL(specifier, context.parentURL)
    if (specifier.endsWith('.json')) return { url: url.href, shortCircuit: true, importAttributes: { type: 'json' } }
    for (const ext of ['.tsx', '.ts', '/index.ts']) {
      if (existsSync(new URL(url.href + ext))) return next(url.href + ext, context)
    }
    return next(specifier, context)
  },
  load(url, context, next) {
    if (url.endsWith('.css')) return { format: 'module', source: '', shortCircuit: true }
    if (!url.endsWith('.tsx')) return next(url, context)
    const { outputText } = ts.transpileModule(readFileSync(new URL(url), 'utf8'), {
      fileName: url, compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext },
    })
    return { format: 'module', source: outputText, shortCircuit: true }
  },
})

const { absoluteUrl, mapLink, mapView, routes, subpages } = await import('../lib/routes.ts')
const { homeData, jsonLd, pageData, pageMetadata } = await import('../lib/seo.ts')
const { content } = await import('../lib/content/index.ts')
const { dictionaries } = await import('../lib/i18n/locale.ts')
const { homeMetadata, siteMetadata, RootDocument } = await import('../app/document.tsx')
const { placePageScript } = await import('../lib/safariBars.ts')
const { default: sitemap } = await import('../app/sitemap.ts')
const { default: robots } = await import('../app/robots.ts')
const { isInHour, priceHours, priceRange } = await import('../lib/price-hours.ts')
const { buildPriceData } = await import('../lib/api/prices.ts')
const { COLUMNS, latestFigures, municipalityRows } = await import('../lib/municipality-table.ts')
const { municipalities } = await import('../lib/statistics.ts')
const { ContentPage } = await import('../components/pages/ContentPage.tsx')
const { JsonLd } = await import('../components/pages/JsonLd.tsx')
const { AboutPage } = await import('../components/pages/AboutPage.tsx')
const { PricesPage, PriceTables } = await import('../components/pages/PricesPage.tsx')
const { MunicipalitiesPage, MunicipalitiesContent } = await import('../components/pages/MunicipalitiesPage.tsx')
const { RichText } = await import('../components/pages/RichText.tsx')

const locales = ['da', 'en']
const pages = Object.keys(routes).flatMap(topic => locales.map(locale => ({ topic, locale, path: routes[topic][locale] })))
const metadataOf = ({ topic, locale }) => topic === 'home' ? homeMetadata(locale) : pageMetadata(topic, locale, content[locale].pages[topic])
const render = (locale, element) => renderToStaticMarkup(h(RootDocument, { locale }, element))
const text = html => html.replace(/<script.*?<\/script>/gs, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

test('every address in the route table has a page, and every page is in the table', () => {
  assert.equal(new Set(pages.map(page => page.path)).size, pages.length)
  for (const { locale, path } of pages) {
    assert.match(path, locale === 'da' ? /^\/(?!en(\/|$))[a-z-]*$/ : /^\/en(\/[a-z-]+)?$/)
    assert.ok(existsSync(new URL(`../app/(${locale})${path === '/' ? '' : path}/page.tsx`, import.meta.url)), path)
  }
  for (const [locale, folder] of [['da', '../app/(da)'], ['en', '../app/(en)/en']]) {
    const slugs = readdirSync(new URL(folder, import.meta.url), { withFileTypes: true })
      .filter(entry => entry.isDirectory() && entry.name !== '[...missing]').map(entry => entry.name)
    assert.deepEqual(slugs.sort(), subpages.map(topic => routes[topic][locale].split('/').pop()).sort())
  }
})

test('each page has its own title, canonical, alternates and complete link preview', () => {
  const all = pages.map(page => ({ ...page, metadata: metadataOf(page) }))
  for (const key of ['title', 'description']) {
    assert.equal(new Set(all.map(({ metadata }) => metadata[key].absolute ?? metadata[key])).size, all.length, key)
  }
  for (const { topic, locale, path, metadata } of all) {
    const title = metadata.title.absolute
    assert.match(title, /Danmark Monitor/)
    assert.ok(metadata.description.length >= 110 && metadata.description.length <= 170, `${path}: ${metadata.description.length}`)
    assert.equal(metadata.alternates.canonical, path)
    assert.deepEqual(metadata.alternates.languages, { da: routes[topic].da, en: routes[topic].en, 'x-default': routes[topic].da })
    assert.deepEqual(metadata.robots, { index: true, follow: true })
    const { openGraph, twitter } = metadata
    assert.equal(openGraph.url, path)
    assert.equal(openGraph.title, title)
    assert.equal(openGraph.description, metadata.description)
    assert.equal(openGraph.siteName, 'Danmark Monitor')
    assert.equal(openGraph.locale, locale === 'da' ? 'da_DK' : 'en_GB')
    assert.equal(twitter.card, 'summary_large_image')
    assert.equal(twitter.title, title)
    const [image] = openGraph.images
    assert.deepEqual([image.width, image.height], [1200, 630])
    assert.equal(twitter.images[0].url, image.url)
    assert.ok(existsSync(new URL('../public' + image.url, import.meta.url)))
  }
  // Missing pages have only this, so it must not describe or point to a real page.
  for (const key of ['alternates', 'robots', 'openGraph', 'twitter']) assert.equal(siteMetadata[key], undefined)
})

test('the Home Screen manifest requests standalone mode and points to correctly sized PNGs', async () => {
  const { default: manifest } = await import('../app/manifest.ts')
  const { display, icons } = manifest()
  assert.equal(display, 'standalone')
  for (const size of [192, 512]) {
    const icon = icons.find(item => item.sizes === `${size}x${size}` && item.type === 'image/png')
    assert.ok(icon, `missing ${size}px icon`)
    const png = readFileSync(new URL('../public' + icon.src, import.meta.url))
    assert.equal(png.toString('ascii', 1, 4), 'PNG')
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [size, size])
  }
})

test('the sitemap lists every page once with both languages and no invented dates', () => {
  const entries = sitemap()
  assert.deepEqual(entries.map(entry => entry.url).sort(), pages.map(page => absoluteUrl(page.path)).sort())
  for (const { url, alternates, lastModified } of entries) {
    assert.equal(lastModified, undefined)
    const { da, en, 'x-default': fallback } = alternates.languages
    assert.ok([da, en].includes(url))
    assert.equal(fallback, da)
  }
  assert.equal(entries[0].url, 'https://danmark-monitor.vercel.app')
  assert.deepEqual(robots(), { rules: { userAgent: '*', allow: '/' }, sitemap: 'https://danmark-monitor.vercel.app/sitemap.xml' })
})

test('llms.txt links to exactly the pages that exist', () => {
  const file = readFileSync(new URL('../public/llms.txt', import.meta.url), 'utf8')
  const links = [...file.matchAll(/\]\((https:\/\/danmark-monitor[^)]*)\)/g)].map(match => match[1])
  assert.deepEqual(links.sort(), pages.map(page => absoluteUrl(page.path)).sort())
})

test('structured data survives hostile text and describes the page it is on', () => {
  const hostile = '</script><script>alert(1)</script><!-- "quoted" \u00e6'
  const escaped = jsonLd({ name: hostile })
  assert.doesNotMatch(escaped, /</)
  assert.equal(JSON.parse(escaped).name, hostile)
  const script = renderToStaticMarkup(h(JsonLd, { data: { name: hostile } }))
  assert.equal(script, `<script type="application/ld+json">${escaped}</script>`)
  for (const locale of locales) {
    const [site, app] = homeData(locale, 'Text')['@graph']
    assert.deepEqual([site['@type'], app['@type']], ['WebSite', 'WebApplication'])
    assert.deepEqual(app.sameAs, 'https://github.com/ebuojr/DanmarkMonitor')
    assert.equal(app.isAccessibleForFree, true)
    for (const topic of subpages) {
      const things = pageData(topic, locale, content[locale].pages[topic])['@graph']
      const ids = new Set(things.map(thing => thing['@id']))
      const page = things.find(thing => /Page$/.test(thing['@type']))
      assert.equal(page.url, absoluteUrl(routes[topic][locale]))
      assert.equal(page.inLanguage, locale)
      assert.ok(ids.has(page.isPartOf['@id']) && ids.has(page.breadcrumb['@id']))
      assert.equal(page.mainEntity, undefined)
    }
  }
})

test('a map link accepts only known views', () => {
  for (const view of ['transport', 'ships', 'energy', 'statistics']) assert.equal(mapView('#' + view), view)
  for (const hash of ['', '#', 'ships', '#SHIPS', '#ships ', '#constructor', '#__proto__', '#overview', '#ships&x']) assert.equal(mapView(hash), undefined)
  assert.equal(mapLink('da', 'ships'), '/#ships')
  assert.equal(mapLink('en', 'ships'), '/en#ships')
  assert.equal(mapLink('en'), '/en')
})

for (const locale of locales) {
  test(`${locale} sends the iPhone setup before the first map element`, async () => {
    const { default: Home } = await import(`../app/(${locale})${locale === 'en' ? '/en' : ''}/page.tsx`)
    const html = render(locale, h(Home))
    const script = `<script>${placePageScript}</script>`
    const monitor = html.indexOf('class="monitor"')
    assert.ok(monitor > 0)
    assert.ok(html.slice(0, monitor).includes(script))
  })

  test(`${locale} pages have one heading, their own language link and working internal links`, () => {
    const other = locale === 'da' ? 'en' : 'da'
    const paths = new Set(pages.filter(page => page.locale === locale).map(page => page.path))
    for (const topic of subpages) {
      const html = render(locale, topic === 'about' ? h(AboutPage, { locale }) : h(ContentPage, { topic, locale }))
      assert.ok(!html.includes(placePageScript), topic)
      assert.ok(html.includes(`<html lang="${locale}"`))
      assert.equal(html.match(/<h1/g).length, 1)
      assert.ok(html.includes(`href="${routes[topic][other]}" hrefLang="${other}"`), topic)
      const links = [...html.matchAll(/href="(\/[^"]*)"/g)].map(match => match[1]).filter(href => href !== routes[topic][other])
      for (const href of links) {
        const [path, hash] = href.split('#')
        assert.ok(paths.has(path), `${topic}: ${href}`)
        if (hash) assert.ok(mapView('#' + hash), href)
      }
      for (const next of subpages) if (next !== topic) assert.ok(links.includes(routes[next][locale]))
      // No leftovers of the link notation.
      assert.doesNotMatch(text(html), /\]\(|\*\*|undefined|NaN/)
    }
  })
}

test('page text links escape their words and isolate other sites', () => {
  const html = renderToStaticMarkup(h(RichText, { text: '**[A & B](/om):** <i> [C](https://example.org/)' }))
  assert.match(html, /<b><a href="\/om">A &amp; B<\/a>:<\/b>/)
  assert.match(html, /&lt;i&gt; <a href="https:\/\/example.org\/" target="_blank" rel="noopener noreferrer">C<\/a>/)
})

test('a price page crossing midnight shows only the new Danish day, even if its first load fails', async t => {
  let now = Date.parse('2026-12-31T22:59:59.950Z')
  t.mock.method(Date, 'now', () => now)
  t.mock.method(console, 'error', () => {})
  const days = []
  t.mock.method(globalThis, 'fetch', async url => {
    const day = url.searchParams.get('start')
    days.push(day)
    if (day === '2026-12-31') {
      now += 100
      return Response.json({ records: [{ TimeUTC: '2026-12-31T22:45:00', PriceArea: 'DK1', DayAheadPriceDKK: 9999 }] })
    }
    if (days.length === 2) return new Response(null, { status: 503 })
    return Response.json({ records: ['DK1', 'DK2'].map((PriceArea, i) => ({
      TimeUTC: '2026-12-31T23:00:00', PriceArea, DayAheadPriceDKK: i ? 0 : -125,
    })) })
  })

  const down = render('da', await PricesPage({ locale: 'da' }))
  assert.deepEqual(days, ['2026-12-31', '2027-01-01'])
  assert.ok(down.includes(content.da.prices.unavailable))
  assert.doesNotMatch(down, /<table|999,90|31\. december 2026/)
  now += 60_000
  const recovered = render('en', await PricesPage({ locale: 'en' }))
  assert.match(text(recovered), /At 00:00, electricity costs -12\.50 .* and 0\.00 .*1 January 2027/)
  assert.ok(recovered.includes(content.en.prices.partial))
  assert.equal(recovered.match(/aria-current="time"/g).length, 1)
  assert.doesNotMatch(text(recovered), /999\.90|31 December 2026/)
})

test('a slow income feed and failed unemployment feed leave the population and growth columns readable', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  t.mock.method(console, 'error', () => {})
  const income = Promise.withResolvers()
  const codes = ['000', ...municipalities.map(m => m.code)]
  const periods = Array.from({ length: 37 }, (_, i) =>
    (2023 + Math.floor(i / 12)) + 'M' + String(1 + i % 12).padStart(2, '0'))
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (url.includes('INDKP101')) return income.promise
    if (url.includes('AUP01')) return new Response(null, { status: 503 })
    if (url.includes('/tableinfo/')) return Response.json({ active: true, variables: [{ time: true, values: periods.map(id => ({ id })) }] })
    const { table, variables } = JSON.parse(init.body)
    const axes = Object.fromEntries(variables.map(v => [v.code, v.values]))
    const domains = { ...axes, OMRÅDE: codes, ContentsCode: [table] }
    const dimension = { id: Object.keys(domains), size: Object.values(domains).map(values => values.length) }
    for (const [axis, values] of Object.entries(domains)) {
      dimension[axis] = { category: { index: Object.fromEntries(values.map((id, i) => [id, i])) } }
    }
    const value = codes.flatMap(() => periods.map((_, i) => i === 36 ? 10100 : 10000))
    return Response.json({ dataset: { dimension, value, updated: '2026-01-20T07:00:00Z' } })
  })
  const page = MunicipalitiesPage({ locale: 'en' })
  await new Promise(resolve => setImmediate(resolve))
  t.mock.timers.tick(8000)
  const html = render('en', await page)
  income.resolve(new Response(null, { status: 503 }))
  assert.ok(html.includes(content.en.municipalities.unavailable))
  assert.doesNotMatch(html, /"Dataset"/)
  assert.equal(html.match(/<th scope="row">/g).length, 99)
  assert.match(html, /Copenhagen<\/th><td>10,100<\/td><td>\+1\.00<\/td><td>–<\/td><td>–<\/td>/)
})

/** A full Danish day where each quarter costs its number in DKK/MWh. */
function day(now, skip = () => false) {
  const start = Date.parse(now) - 2 * 86_400_000
  const records = Array.from({ length: 4 * 96 }, (_, i) => start + i * 900_000).flatMap((instant, i) => ['DK1', 'DK2'].map(PriceArea => ({
    TimeUTC: new Date(instant).toISOString().slice(0, 19), PriceArea, DayAheadPriceDKK: skip(instant, PriceArea) ? null : i * 10,
  })))
  return buildPriceData(records, Date.parse(now))
}

test('hours are averages of four quarters, and a gap makes the hour unknown', () => {
  const gap = Date.parse('2026-12-22T05:15:00Z')
  const data = day('2026-12-22T12:00:00Z', (instant, area) => instant === gap && area === 'DK1')
  const hours = priceHours(data.series)
  assert.equal(hours.length, 24)
  assert.equal(hours[0].label, '00:00–01:00')
  assert.equal(hours[23].label, '23:00–00:00')
  const first = data.series.slice(0, 4).map(point => point.dk1)
  assert.equal(hours[0].dk1, (first[0] + first[1] + first[2] + first[3]) / 4)
  // 153.985 is an exact half, which plain addition of these readings misses.
  const quarters = [153.99, 153.98, 153.97, 154].map((dk1, i) => ({ hourDK: '2026-12-22T15:00:00', startUTC: `2026-12-22T14:${15 * i || '00'}:00Z`, dk1, dk2: null }))
  assert.equal(priceHours(quarters)[0].dk1, 153.985)
  assert.equal(hours[6].dk1, null)
  assert.notEqual(hours[6].dk2, null)
  assert.ok(hours.every(hour => !hour.repeat))
  // The average of a day with a hole would not be the day's average.
  assert.equal(priceRange(hours, 'dk1').average, null)
  assert.ok(Number.isFinite(priceRange(hours, 'dk2').average))
  assert.equal(priceRange(hours, 'dk1').low.label, '00:00–01:00')
  assert.equal(priceRange(hours, 'dk1').high.label, '23:00–00:00')
  assert.equal(hours.filter(hour => isInHour(hour, data.current)).map(hour => hour.label).join(), '13:00–14:00')
  assert.equal(priceRange(priceHours([]), 'dk1'), null)
  assert.ok(!isInHour(hours[0], null))
})

test('days with a clock change have 23 or 25 hours, with 02:00 told apart', () => {
  const spring = priceHours(day('2026-03-29T12:00:00Z').series)
  assert.equal(spring.length, 23)
  assert.deepEqual(spring.slice(1, 3).map(hour => hour.label), ['01:00–02:00', '03:00–04:00'])
  assert.ok(spring.every(hour => hour.dk1 != null && !hour.repeat))
  const autumn = priceHours(day('2026-10-25T12:00:00Z').series)
  assert.equal(autumn.length, 25)
  assert.deepEqual(autumn.slice(1, 5).map(hour => [hour.label, hour.repeat]), [
    ['01:00–02:00', undefined], ['02:00–03:00', 'first'], ['02:00–03:00', 'second'], ['03:00–04:00', undefined],
  ])
  assert.notEqual(autumn[2].dk1, autumn[3].dk1)
  const html = renderToStaticMarkup(h(PriceTables, { data: day('2026-10-25T00:30:00Z'), date: 'x', locale: 'da' }))
  assert.match(html, /sommertid.*normaltid/)
  assert.equal(html.match(/aria-current="time"/g).length, 1)
})

test('a missing price area still shows the other area during the second autumn 02:00', () => {
  const data = day('2026-10-25T01:30:00Z', (_, area) => area === 'DK1')
  const hours = priceHours(data.series)
  assert.equal(priceRange(hours, 'dk1'), null)
  assert.equal(hours.filter(hour => isInHour(hour, data.current))[0].repeat, 'second')
  const html = renderToStaticMarkup(h(PriceTables, { data, date: '25 October 2026', locale: 'en' }))
  const [current] = html.match(/<tr aria-current="time">.*?<\/tr>/g)
  assert.match(current, /02:00–03:00.*standard time/)
  assert.match(current, /Missing<\/span><\/td><td>\d+\.\d\d<\/td>/)
  assert.doesNotMatch(html, /undefined|NaN|Infinity/)
})

test('all 98 municipalities are listed with their period, with or without the source', () => {
  const codes = ['000', ...municipalities.map(area => area.code)]
  const data = column => ({
    periods: ['2026M10', '2026M11'], updatedAt: '2026-12-10T07:00:00Z',
    series: { [column]: Object.fromEntries(codes.map((code, i) => [code, [1, i * 1000]])) },
  })
  const full = Object.fromEntries(COLUMNS.map(column => [column, latestFigures(data(column), column)]))
  assert.equal(full.population.period, '2026M11')
  const { rows } = municipalityRows(full)
  assert.equal(rows.length, 98)
  assert.equal(rows[0].code, municipalities.at(-1).code)
  assert.throws(() => latestFigures(data('population'), 'income'))

  // One unknown population must not promote another municipality to the largest.
  const partial = { ...full, population: { ...full.population, values: { ...full.population.values, [rows[0].code]: null } } }
  const known = render('en', h(MunicipalitiesContent, { figures: partial, locale: 'en' }))
  assert.ok(known.includes(content.en.municipalities.partialLead(98)))
  assert.doesNotMatch(known, /The largest is|"Dataset"/)

  const none = Object.fromEntries(COLUMNS.map(column => [column, null]))
  for (const locale of locales) {
    const cells = html => html.match(/<tbody>.*<\/tbody>/s)[0].match(/<th scope="row">/g).length
    const html = render(locale, h(MunicipalitiesContent, { figures: full, locale }))
    assert.equal(cells(html), 99)
    const [, json] = /<script type="application\/ld\+json">(.*?)<\/script>/s.exec(html)
    const dataset = JSON.parse(json)['@graph'].find(thing => thing['@type'] === 'Dataset')
    assert.equal(dataset.license, 'https://creativecommons.org/licenses/by/4.0/')
    assert.equal(dataset.dateModified, '2026-12-10T07:00:00Z')

    const down = render(locale, h(MunicipalitiesContent, { figures: none, locale }))
    assert.equal(cells(down), 98)
    assert.ok(down.includes(content[locale].municipalities.unavailable))
    assert.doesNotMatch(down, /"Dataset"/)
    assert.doesNotMatch(text(down), /undefined|NaN/)
    const names = [...down.match(/<tbody>.*<\/tbody>/s)[0].matchAll(/<th scope="row">([^<]+)/g)].map(match => match[1])
    assert.ok(names.includes(locale === 'da' ? 'København' : 'Copenhagen'))
  }
  assert.ok(render('da', h(MunicipalitiesContent, { figures: { ...full, income: null }, locale: 'da' })).includes(content.da.municipalities.unavailable))
})

test('both languages say the same amount, and English holds no Danish', () => {
  const shape = (node, path = '') => typeof node === 'object' && node
    ? Object.keys(node).sort().flatMap(key => shape(node[key], path + '.' + key)) : [path + ':' + typeof node]
  assert.deepEqual(shape(content.en), shape(content.da))
  for (const topic of subpages) {
    assert.notEqual(content.en.pages[topic].heading, content.da.pages[topic].heading)
    assert.doesNotMatch(JSON.stringify(content.en.pages[topic]).replace(/øre|Møn|Christiansø/g, ''), /[æøå]/i)
    assert.ok(dictionaries.en.links[topic] && dictionaries.da.links[topic])
  }
})
