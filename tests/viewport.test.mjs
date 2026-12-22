import assert from 'node:assert/strict'
import test from 'node:test'
import maplibregl from 'maplibre-gl'
import { observeViewport } from '../lib/map/viewport.ts'

// Keep MapLibre's real once/off and nested event dispatch. Model the camera's
// synchronous moveend on stop, before the next animation starts.
function setup(t) {
  const original = globalThis.ResizeObserver
  let resize
  globalThis.ResizeObserver = class {
    constructor(callback) { resize = callback }
    observe() {}
    disconnect() { resize = undefined }
  }
  t.after(() => { globalThis.ResizeObserver = original })
  const rect = { top: 0, bottom: 800, left: 0, right: 1200, width: 1200, height: 800 }
  const container = { clientWidth: 1200, clientHeight: 800, getBoundingClientRect: () => rect }
  let left = 20
  const frame = { getBoundingClientRect: () => ({ ...rect, left, width: rect.width - left }) }
  const gestures = { enable() {}, disable() {}, enableRotation() {}, disableRotation() {} }
  const camera = { center: [11, 56], zoom: 6, pitch: 0, bearing: 0 }
  let destination
  const map = Object.assign(new maplibregl.Evented(), {
    dragRotate: gestures, touchPitch: gestures, touchZoomRotate: gestures, keyboard: gestures,
    getContainer: () => container, resize() {}, isMoving: () => !!destination,
    getCenter: () => camera.center, getZoom: () => camera.zoom, getPadding: () => camera.padding,
    getPitch: () => camera.pitch, getBearing: () => camera.bearing,
    stop() {
      if (!destination) return
      destination = undefined
      this.fire('moveend')
    },
    jumpTo(options) {
      this.stop()
      Object.assign(camera, options)
      this.fire('movestart').fire('move').fire('moveend')
    },
    setPadding(padding) { this.jumpTo({ padding }) },
    fitBounds(bounds, options) { this.jumpTo(options) },
    easeTo(options) {
      this.stop()
      destination = options
      this.fire('movestart')
    },
  })
  const viewport = observeViewport(map, frame)
  viewport.leaveOverview()
  return {
    map, viewport, camera, target: () => destination,
    panel(width) { left = width; resize() },
    finish() { Object.assign(camera, destination); map.stop() },
  }
}

test('a panel slide preserves a custom camera, and sync applies the latest frame before a route fit', t => {
  const { panel, map, camera, target, viewport, finish } = setup(t)
  map.jumpTo({ center: [10.5, 57], zoom: 10 })
  panel(360)
  assert.equal(target().duration, 320)
  assert.equal(target().padding.left, 360)
  finish()
  assert.deepEqual(camera.center, [10.5, 57])
  assert.equal(camera.zoom, 10)
  panel(20)
  camera.padding = { ...camera.padding, left: 180 }
  viewport.sync()
  assert.equal(map.isMoving(), false)
  assert.equal(camera.padding.left, 20)
  assert.ok(!map.listens('moveend'))
  viewport.dispose()
})

test('interrupting a flat reset outside overview defers levelling until the replacement flight finishes', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { map, viewport, camera, target, finish } = setup(t)
  viewport.setTilt(true)
  finish()
  viewport.setTilt(false)
  camera.pitch = 25
  camera.bearing = -6
  map.easeTo({ center: [10, 55], zoom: 10, duration: 450 })
  t.mock.timers.tick(1)
  assert.equal(target().duration, 450)
  finish()
  t.mock.timers.tick(1)
  assert.equal(target().pitch, 0)
  finish()
  t.mock.timers.tick(1)
  assert.deepEqual(camera.center, [10, 55])
  assert.deepEqual([camera.pitch, camera.bearing], [0, 0])
  assert.equal(map.isMoving(), false)
  assert.ok(!map.listens('moveend'))
  viewport.dispose()
})

test('a wheel zoom that cuts a panel slide short still ends with the right padding', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { panel, map, camera, finish, viewport } = setup(t)
  panel(460)
  camera.padding = { ...camera.padding, left: 237 }
  map.easeTo({ zoom: 8 })
  t.mock.timers.tick(1)
  assert.equal(camera.padding.left, 237)
  finish()
  t.mock.timers.tick(1)
  finish()
  t.mock.timers.tick(1)
  assert.equal(camera.padding.left, 460)
  assert.equal(camera.zoom, 8)
  assert.equal(map.isMoving(), false)
  assert.ok(!map.listens('moveend'))
  viewport.dispose()
})

test('going home halfway through a slide also completes the padding', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { panel, camera, finish, viewport, map } = setup(t)
  panel(460)
  camera.padding = { ...camera.padding, left: 237 }
  viewport.home()
  finish()
  t.mock.timers.tick(1)
  assert.equal(camera.padding.left, 460)
  assert.equal(map.isMoving(), false)
  viewport.dispose()
})

test('a route is fitted to the final free area, and no later card change returns to the whole country', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { panel, map, camera, target, finish, viewport } = setup(t)
  viewport.home()
  finish()
  t.mock.timers.tick(1)
  const paddings = [], fits = []
  const fitBounds = map.fitBounds
  map.fitBounds = function (bounds, options) {
    fits.push(options)
    paddings.push(camera.padding.left)
    return fitBounds.call(this, bounds, { center: [12.5, 55.7], zoom: 12, ...options, padding: camera.padding })
  }
  panel(200) // the card opens
  viewport.show([[12.4, 55.6], [12.6, 55.8]], 14)
  assert.equal(paddings.at(-1), 200)
  assert.equal(fits.at(-1).maxZoom, 14)
  assert.equal(target().zoom, 12)
  finish()
  t.mock.timers.tick(1)
  panel(250) // the list of stops opens, so the same route is fitted again
  finish()
  t.mock.timers.tick(1)
  assert.equal(paddings.at(-1), 250)
  assert.equal(fits.at(-1).maxZoom, 14)
  viewport.release()
  const count = fits.length
  panel(300) // the card closes, and the view stays
  finish()
  t.mock.timers.tick(1)
  assert.equal(fits.length, count)
  assert.equal(camera.zoom, 12)
  assert.equal(camera.padding.left, 300)
  viewport.dispose()
})
