import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { registerHooks } from 'node:module'
import test from 'node:test'
import { createPropertyExpression, latest } from '@maplibre/maplibre-gl-style-spec'

registerHooks({
  resolve(specifier, context, next) {
    if (!specifier.startsWith('@/')) return next(specifier, context)
    const json = specifier.endsWith('.json')
    const url = new URL('../' + specifier.slice(2) + (json ? '' : '.ts'), import.meta.url)
    return json ? { url: url.href, shortCircuit: true, importAttributes: { type: 'json' } } : next(url.href, context)
  },
})
const { municipalities, statDomain, statHeight } = await import('../lib/statistics.ts')
const { columnHeight, labelPoints } = await import('../lib/map/columns.ts')
const { observeViewport } = await import('../lib/map/viewport.ts')

test('column heights share one scale across the visible periods and leave out the national total', () => {
  const series = { '000': [9999, 9999, 9999], 101: [50, 10, 40], 530: [900, null, 20] }
  assert.deepEqual(statDomain(series, 1, 2), [10, 40])
  assert.equal(statDomain({ '000': [1] }, 0, 0), null)
  assert.equal(statDomain(undefined, 0, 0), null)
})

test('missing values lie flat, negative growth stays visible and order is preserved', () => {
  const domain = [-2, 3]
  assert.equal(statHeight(domain, null), 0)
  assert.equal(statHeight(null, 5), 0)
  assert.ok(statHeight(domain, -2) > 0)
  assert.ok(statHeight(domain, -1) < statHeight(domain, 0))
  assert.equal(statHeight(domain, 3), 1)
  assert.ok(Number.isFinite(statHeight([4, 4], 4)))
})

test('MapLibre keeps the same column height across the full map zoom range', () => {
  const share = ['match', ['get', 'code'], 101, statHeight([0, 100], 60), 0]
  const expression = createPropertyExpression(columnHeight(share, 100), latest['paint_fill-extrusion']['fill-extrusion-height'])
  assert.equal(expression.result, 'success')
  const feature = { type: 'Polygon', properties: { code: 101 } }
  const pixels = zoom => expression.value.evaluate({ zoom }, feature) * 2 ** zoom / 43770
  for (const zoom of [0, 2, 3.5, 4, 6.3, 9.5, 12, 16]) {
    assert.ok(Math.abs(pixels(zoom) / pixels(6) - 1) < 1e-6, 'zoom ' + zoom)
  }
})

test('every municipality has one label inside its bounds', async () => {
  const shapes = JSON.parse(await readFile(new URL('../public/maps/kommuner.geojson', import.meta.url), 'utf8'))
  const points = new Map(labelPoints(shapes).map(p => [p.code, p.point]))
  assert.equal(points.size, 98)
  for (const { code, bounds: [w, s, e, n] } of municipalities) {
    const [x, y] = points.get(code)
    assert.ok(x > w && x < e && y > s && y < n, code)
  }
})

test('tilt and rotation belong to the 3D map only, and leaving levels it after a flight', async t => {
  const old = globalThis.ResizeObserver
  globalThis.ResizeObserver = class { observe() {} disconnect() {} }
  t.after(() => { globalThis.ResizeObserver = old })
  const enabled = {}, eased = [], fits = [], waiting = []
  let moving = false, camera = { pitch: 0, bearing: 0 }
  const handler = (name, on = 'enable', off = 'disable') => ({ [on]() { enabled[name] = true }, [off]() { enabled[name] = false } })
  const box = { top: 0, left: 0, right: 400, bottom: 700, width: 400, height: 700 }
  const element = { clientWidth: 400, clientHeight: 700, getBoundingClientRect: () => box }
  const map = {
    dragRotate: handler('drag'), touchPitch: handler('pitch'),
    touchZoomRotate: handler('touch', 'enableRotation', 'disableRotation'),
    keyboard: handler('keys', 'enableRotation', 'disableRotation'),
    on() {}, off() {}, once: (_, fn) => waiting.push(fn), stop() {}, resize() {}, setPadding() {}, getPadding: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
    getContainer: () => element, isMoving: () => moving,
    getPitch: () => camera.pitch, getBearing: () => camera.bearing,
    cameraForBounds: () => ({ center: [11, 56], zoom: 6 }),
    fitBounds: (_, options) => { fits.push(options); camera = options },
    easeTo: options => { eased.push(options); camera = options },
  }
  const viewport = observeViewport(map, element)
  assert.deepEqual(enabled, { drag: false, pitch: false, touch: false, keys: false })
  viewport.setTilt(true)
  assert.ok(Object.values(enabled).every(Boolean))
  assert.ok(eased.pop().pitch > 0)
  viewport.leaveOverview()
  moving = true
  viewport.setTilt(false)
  assert.ok(Object.values(enabled).every(on => !on))
  assert.equal(eased.length, 0)
  moving = false
  const settled = () => new Promise(resolve => setTimeout(resolve, 5))
  waiting.splice(0).forEach(fn => fn())
  await settled()
  assert.equal(eased.at(-1).pitch, 0)
  assert.equal(eased.at(-1).bearing, 0)

  // Leaving from the national view, with a zoom button cutting the way out short.
  viewport.home()
  viewport.setTilt(true)
  waiting.length = 0
  viewport.setTilt(false)
  camera = { pitch: 49, bearing: -11 }
  waiting.splice(0).forEach(fn => fn())
  await settled()
  assert.equal(camera.pitch, 0)
  assert.equal(camera.bearing, 0)
})
