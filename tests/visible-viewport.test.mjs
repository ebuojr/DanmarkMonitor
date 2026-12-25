import assert from 'node:assert/strict'
import { createRequire, registerHooks } from 'node:module'
import test, { mock } from 'node:test'

registerHooks({
  resolve(specifier, context, next) {
    return next(specifier.startsWith('@/') ? new URL('../' + specifier.slice(2) + '.ts', import.meta.url).href : specifier, context)
  },
})

// Runs the real hook's setup without mounting a browser or loading MapLibre.
let cleanup
mock.method(createRequire(import.meta.url)('react'), 'useLayoutEffect', setup => { cleanup = setup() })
const { useVisibleViewport: run } = await import('../lib/hooks/useVisibleViewport.ts')

function start(t, { host, root, extra = {} }) {
  const frames = new Map()
  let id = 0
  const globals = {
    window: host, document: { documentElement: root, activeElement: null },
    requestAnimationFrame: fn => { frames.set(++id, fn); return id },
    cancelAnimationFrame: key => frames.delete(key), ...extra,
  }
  for (const [name, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value })
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original)
      else delete globalThis[name]
    })
  }
  run()
  const flush = () => { for (const [key, fn] of [...frames]) { frames.delete(key); fn() } }
  return { flush, frames, cleanup: () => cleanup() }
}

function fakeRoot(clientHeight) {
  const style = new Map(), attributes = new Set()
  return {
    style, attributes,
    root: {
      clientHeight,
      style: { setProperty: style.set.bind(style), removeProperty: style.delete.bind(style) },
      setAttribute: name => { attributes.add(name) },
      removeAttribute: name => { attributes.delete(name) },
    },
  }
}

test('browser bars and keyboard update the shared map and drawer viewport without interfering with pinch zoom', async t => {
  const { style, attributes, root } = fakeRoot(756)
  const viewport = Object.assign(new EventTarget(), { height: 756, offsetTop: 0, scale: 1 })
  const host = Object.assign(new EventTarget(), { innerHeight: 756, visualViewport: viewport })
  const { flush, frames, cleanup } = start(t, { host, root })
  const checkFrame = (height, top) => {
    assert.equal(frames.size, 1)
    flush()
    assert.equal(style.get('--visible-height'), height)
    assert.equal(style.get('--visible-top'), top)
  }
  assert.equal(attributes.size, 0)
  assert.equal(style.get('--visible-height'), '756px')
  viewport.height = 638
  viewport.dispatchEvent(new Event('resize'))
  host.dispatchEvent(new Event('resize'))
  checkFrame('638px', '0px')

  Object.assign(viewport, { height: 360, offsetTop: 105 })
  viewport.dispatchEvent(new Event('scroll'))
  checkFrame('360px', '105px')
  Object.assign(viewport, { height: 180, scale: 2 })
  viewport.dispatchEvent(new Event('resize'))
  checkFrame('360px', '105px')

  Object.assign(viewport, { height: 756, offsetTop: 0, scale: 1 })
  host.dispatchEvent(new Event('pageshow'))
  checkFrame('756px', '0px')
  viewport.dispatchEvent(new Event('resize'))
  cleanup()
  viewport.dispatchEvent(new Event('scroll'))
  host.dispatchEvent(new Event('resize'))
  assert.equal(frames.size, 0)
  assert.equal(style.size, 0)
})

test('on iPhone the page rests scrolled down so the map continues behind the bars', async t => {
  const { style, attributes, root } = fakeRoot(660)
  const viewport = Object.assign(new EventTarget(), { height: 660, offsetTop: 0, scale: 1 })
  const host = Object.assign(new EventTarget(), {
    innerWidth: 402, innerHeight: 660, visualViewport: viewport, scrollY: 0,
    scrollTo({ top }) { host.scrollY = top },
  })
  const screen = { width: 402, height: 874 }
  const { flush, frames, cleanup } = start(t, { host, root, extra: { screen, CSS: { supports: () => true } } })
  assert.ok(attributes.has('data-iphone'))
  assert.equal(style.get('--bleed'), '150px')
  assert.equal(style.get('--page-height'), '960px')
  assert.equal(style.get('--page-top'), '150px')
  assert.equal(host.scrollY, 150)

  // Magnifying the page can move both viewports. Do not recenter it until
  // the user has returned to normal scale, even after a history restore.
  host.scrollY = 95
  Object.assign(viewport, { scale: 2, height: 330, offsetTop: 70 })
  host.dispatchEvent(new Event('scroll'))
  viewport.dispatchEvent(new Event('resize'))
  flush()
  assert.equal(host.scrollY, 95)
  assert.equal(style.get('--visible-height'), '660px')
  assert.equal(style.get('--page-top'), '150px')
  Object.assign(viewport, { scale: 1, height: 660, offsetTop: 0 })
  host.dispatchEvent(new Event('pageshow'))
  flush()
  assert.equal(host.scrollY, 150)

  // A stray scroll or a tap on the status bar returns to the resting place.
  host.scrollY = 0
  host.dispatchEvent(new Event('scroll'))
  flush()
  assert.equal(host.scrollY, 150)

  // Safari reveals a field above the keyboard. Follow it, then come back.
  const field = { matches: () => true }
  document.activeElement = field
  host.scrollY = 210
  Object.assign(viewport, { height: 360, offsetTop: 40 })
  host.dispatchEvent(new Event('scroll'))
  flush()
  assert.equal(host.scrollY, 210)
  assert.equal(style.get('--page-top'), '210px')
  document.activeElement = null
  Object.assign(viewport, { height: 660, offsetTop: 0 })
  host.dispatchEvent(new Event('focusout'))
  flush()
  assert.equal(host.scrollY, 150)
  assert.equal(style.get('--page-top'), '150px')

  // Halfway through a rotation and on the Home Screen there is no room at all.
  // The layout has to stay, or Safari paints its bars in a solid colour.
  // Safari hides its bars then, but its client height still leaves room for them.
  Object.assign(host, { innerWidth: 874, innerHeight: 402 })
  root.clientHeight = 338
  viewport.height = 402
  host.dispatchEvent(new Event('resize'))
  flush()
  assert.equal(style.get('--visible-height'), '402px')
  assert.ok(attributes.has('data-iphone'))
  assert.equal(style.get('--bleed'), '0px')
  assert.equal(host.scrollY, 0)
  Object.assign(host, { innerHeight: 340 })
  host.dispatchEvent(new Event('resize'))
  flush()
  assert.equal(style.get('--bleed'), '62px')
  assert.equal(host.scrollY, 62)
  host.dispatchEvent(new Event('scroll'))
  cleanup()
  // The next page must be free to scroll, even if a measurement was pending.
  host.scrollY = 240
  host.dispatchEvent(new Event('scroll'))
  host.dispatchEvent(new Event('focusout'))
  assert.equal(frames.size, 0)
  assert.equal(host.scrollY, 240)
  assert.equal(style.size + attributes.size, 0)
})

test('an iPad keeps the ordinary page even in a phone-width window', t => {
  const { attributes, root, style } = fakeRoot(940)
  const host = Object.assign(new EventTarget(), { innerWidth: 402, innerHeight: 1000, visualViewport: null })
  const { cleanup } = start(t, { host, root, extra: { screen: { width: 820, height: 1180 }, CSS: { supports: () => true } } })
  assert.equal(attributes.size, 0)
  assert.equal(style.get('--visible-height'), '940px')
  assert.ok(!style.has('--bleed'))
  cleanup()
})

test('the inline script places the page on its own, before React', async () => {
  const { placePageScript } = await import('../lib/safariBars.ts')
  const { style, attributes, root } = fakeRoot(660)
  const listeners = {}, scrolled = []
  const run = supports => new Function('document', 'window', 'screen', 'CSS', 'scrollTo', 'addEventListener', 'requestAnimationFrame', placePageScript)(
    { documentElement: root }, { innerWidth: 402, innerHeight: 660 }, { width: 402, height: 874 }, { supports: () => supports },
    ({ top }) => scrolled.push(top), (name, fn) => { listeners[name] = fn }, fn => fn())
  run(false)
  assert.equal(attributes.size + style.size + scrolled.length + Object.keys(listeners).length, 0)
  run(true)
  assert.ok(attributes.has('data-iphone'))
  assert.equal(style.get('--page-height'), '960px')
  listeners.DOMContentLoaded()
  listeners.load()
  assert.deepEqual(scrolled, [150, 150, 150])
})
