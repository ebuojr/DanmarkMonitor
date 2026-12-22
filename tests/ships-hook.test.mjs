import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'
import { act, createElement, useEffect } from 'react'
import { createRoot } from 'react-dom/client'

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('@/')) {
      return next(new URL('../' + specifier.slice(2) + '.ts', import.meta.url).href, context)
    }
    return next(specifier === './fetcher' ? './fetcher.ts' : specifier, context)
  },
})

test('map, notices and list share live requests, expire old data and recover on their own', async t => {
  // The components render no DOM. Supply only the event targets React and SWR use.
  const doc = Object.assign(new EventTarget(), { nodeType: 9, visibilityState: 'visible', body: {} })
  const host = Object.assign(new EventTarget(), { document: doc, HTMLIFrameElement: class {} })
  const container = Object.assign(new EventTarget(), { ownerDocument: doc, nodeType: 1, nodeName: 'DIV', tagName: 'DIV' })
  for (const [key, value] of Object.entries({ window: host, document: doc, IS_REACT_ACT_ENVIRONMENT: true })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original)
      else delete globalThis[key]
    })
  }
  const { useShips } = await import('../lib/hooks/useShips.ts')
  const root = createRoot(container)
  const start = Date.parse('2026-12-22T08:00:00Z')
  t.mock.timers.enable({ apis: ['Date', 'setInterval', 'setTimeout'], now: start })
  t.mock.method(Math, 'random', () => 0.1) // deterministic SWR retry delays
  let online = true, liveRequests = 0
  const replayRequests = []
  t.mock.method(globalThis, 'fetch', async url => {
    if (url.startsWith('https://ais.openwaters.io/')) {
      liveRequests++
      if (!online) throw new Error('AIS unavailable')
      return Response.json({ features: [{
        id: 219000001, geometry: { coordinates: [11, 55] },
        properties: { kind: 'vessel', type: 70, name: 'Live', seen: new Date().toISOString() },
      }] })
    }
    replayRequests.push(url)
    return Response.json({ date: '2026-12-19', hour: 8, ships: [
      { id: 1, name: 'Replay', track: [28800, 10, 55, 1, 30000, 10.1, 55, 2] },
    ] })
  })

  const states = new Map()
  function Subscriber({ step }) {
    const ships = useShips(true, step)
    useEffect(() => { states.set(step, ships) }, [step, ships])
    return null
  }
  const steps = [5000, 30000, 60000]
  const check = (live, name) => {
    for (const step of steps) {
      const state = states.get(step)
      assert.equal(state.live, live)
      assert.equal(state.ships[0]?.name, name)
      assert.equal(Boolean(state.moment), !live)
      assert.equal(Boolean(state.tracks), !live)
    }
  }
  const tick = ms => act(async () => { t.mock.timers.tick(ms) })
  try {
    await act(async () => root.render(steps.map(step => createElement(Subscriber, { key: step, step }))))
    check(true, 'Live')
    assert.equal(liveRequests, 1)
    const minutes = async n => { for (let i = 0; i < n; i++) await tick(60_000) }
    online = false
    await minutes(8)
    check(true, 'Live')
    assert.deepEqual(replayRequests, [])
    await minutes(3)
    check(false, 'Replay')
    assert.equal(replayRequests[0], '/api/ships?hour=8')
    assert.ok(states.get(5000).ships[0].id < 0)
    // Every minute stays a new attempt, however long the outage.
    const before = liveRequests
    await minutes(5)
    assert.ok(liveRequests - before >= 4)
    online = true
    await minutes(2)
    check(true, 'Live')
    // No polling happens offline, so age alone must end the live state.
    Object.defineProperty(doc, 'visibilityState', { value: 'hidden' })
    await tick(12 * 60_000)
    for (const step of steps) {
      assert.equal(states.get(step).live, false)
      assert.equal(states.get(step).error, true)
      assert.equal(states.get(step).ships.length, 0)
    }
  } finally {
    await act(async () => root.unmount())
  }
})
