import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import test from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ts from 'typescript'

// Node strips types in .ts, but needs JSX transformed to render the real components.
registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.includes('/node_modules/')) return next(specifier, context)
    if (!specifier.startsWith('@/') && !specifier.startsWith('.')) return next(specifier, context)
    const url = specifier.startsWith('@/')
      ? new URL('../' + specifier.slice(2), import.meta.url)
      : new URL(specifier, context.parentURL)
    for (const ext of ['.tsx', '.ts']) {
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

const { LanguageLink } = await import('../components/LanguageLink.tsx')
const { Linked } = await import('../components/ui/linked.tsx')
const { WarningsWidget } = await import('../components/widgets/WarningsWidget.tsx')

for (const [locale, home, other, destination, language, missing, retry] of [
  ['da', '/', 'en', '/en', 'English', 'Siden findes ikke', 'Prøv igen'],
  ['en', '/en', 'da', '/', 'Dansk', 'Page not found', 'Try again'],
]) {
  test(`${locale} layout provides the language switch, recovery pages and canonical URL`, async () => {
    const { default: Layout, metadata: shared } = await import(`../app/(${locale})/layout.tsx`)
    const { homeMetadata } = await import('../app/document.tsx')
    const metadata = homeMetadata(locale)
    // Missing pages inherit the layout, so it must not claim to be the home page.
    assert.equal(shared.alternates, undefined)
    assert.equal(shared.robots, undefined)
    const { default: Missing } = await import(`../app/(${locale})${locale === 'en' ? '/en' : ''}/not-found.tsx`)
    const { default: Failure } = await import(`../app/(${locale})/error.tsx`)
    const render = element => renderToStaticMarkup(h(Layout, null, element))
    assert.equal(metadata.alternates.canonical, home)
    assert.deepEqual(metadata.alternates.languages, { da: '/', en: '/en', 'x-default': '/' })
    for (const variant of ['bar', 'menu', 'row']) {
      const html = render(h(LanguageLink, { variant, className: 'switch' }))
      assert.ok(html.includes(`<html lang="${locale}"`))
      assert.ok(html.includes(`href="${destination}"`))
      assert.ok(html.includes(`hrefLang="${other}"`))
      assert.ok(html.includes(`lang="${other}"`))
      assert.ok(html.includes(language))
    }
    const page = render(h(Missing))
    assert.ok(page.includes(missing))
    assert.ok(page.includes(`href="${home}"`))
    assert.ok(render(h(Failure, { error: new Error(), reset() {} })).includes(retry))
  })
}

test('English alerts distinguish translated headings from Danish prose and flag the list once', async () => {
  const { default: Layout } = await import('../app/(en)/layout.tsx')
  const warnings = ['Gult varsel om kraftig regn', 'Ukendt hændelse'].map((event, id) => ({
    id, event, area: 'Fyn', onset: '22-12-2026 kl. 09:25', expires: '', description: 'Pas på vejene',
  }))
  const html = renderToStaticMarkup(h(Layout, null, h(WarningsWidget, { data: { warnings }, current: true })))
  assert.match(html, /Yellow warning: heavy rain/)
  assert.match(html, /<summary lang="da">.*Ukendt hændelse<\/summary>/)
  assert.equal(html.match(/<p lang="da">Pas på vejene<\/p>/g)?.length, 2)
  assert.equal(html.match(/In Danish/g)?.length, 1)
  assert.match(html, /22 December 2026 at 09:25/)
})

test('source links use supplied destinations in order, escape text and isolate new tabs', () => {
  const html = renderToStaticMarkup(h(Linked, {
    text: 'Read [A & B] and [<details>]', to: ['https://example.org/a', 'https://example.org/b'],
  }))
  assert.deepEqual([...html.matchAll(/href="([^"]+)"/g)].map(match => match[1]), ['https://example.org/a', 'https://example.org/b'])
  assert.equal(html.match(/target="_blank" rel="noopener noreferrer"/g)?.length, 2)
  assert.match(html, />A &amp; B<\/a> and <a .*>&lt;details&gt;<\/a>/)
})
