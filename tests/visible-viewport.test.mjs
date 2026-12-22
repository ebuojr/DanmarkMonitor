import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'

test('browser bars and keyboard update the shared map and drawer viewport without interfering with pinch zoom', async t => {
  // Capture the real hook's setup/cleanup without mounting a browser or loading MapLibre.
  const react = createRequire(import.meta.url)('react')
  let cleanup
  t.mock.method(react, 'useLayoutEffect', setup => { cleanup = setup() })
  const { useVisibleViewport } = await import('../lib/hooks/useVisibleViewport.ts')
  const style = new Map()
  const root = {
    clientHeight: 756,
    style: { setProperty: style.set.bind(style), removeProperty: style.delete.bind(style) },
  }
  const viewport = Object.assign(new EventTarget(), { height: 756, offsetTop: 0, scale: 1 })
  const host = Object.assign(new EventTarget(), { innerHeight: 756, visualViewport: viewport })
  const frames = new Map()
  let id = 0
  const globals = {
    window: host, document: { documentElement: root },
    requestAnimationFrame: fn => { frames.set(++id, fn); return id },
    cancelAnimationFrame: key => frames.delete(key),
  }
  for (const [name, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { configurable: true, value })
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original)
      else delete globalThis[name]
    })
  }
  const checkFrame = (height, top) => {
    assert.equal(frames.size, 1)
    frames.get(id)()
    frames.clear()
    assert.equal(style.get('--visible-height'), height)
    assert.equal(style.get('--visible-top'), top)
  }
  useVisibleViewport()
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
