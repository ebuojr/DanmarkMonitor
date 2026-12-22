import type { Map, LngLatBoundsLike } from 'maplibre-gl'

const sides = ['top', 'bottom', 'left', 'right'] as const

// The CSS frame represents the unobstructed area between floating controls.
// Updating camera padding keeps the same geographical centre after resizing.
export function observeViewport(map: Map, frame: HTMLElement) {
  let overview = true
  let includeEast = false
  let tilted = false
  let disposed = false

  const angle = () => tilted ? { pitch: 50, bearing: -12 } : { pitch: 0, bearing: 0 }
  // Rotation only makes sense with columns. MapLibre otherwise lets a
  // two-finger drag or Shift + arrow keys tilt the ordinary flat map.
  const gestures = () => {
    if (tilted) {
      map.dragRotate.enable()
      map.touchZoomRotate.enableRotation()
      map.touchPitch.enable()
      map.keyboard.enableRotation()
    } else {
      map.dragRotate.disable()
      map.touchZoomRotate.disableRotation()
      map.touchPitch.disable()
      map.keyboard.disableRotation()
    }
  }
  let timer: ReturnType<typeof setTimeout> | undefined
  let applied: ReturnType<typeof padding> | undefined
  // Any zoom, pan or flight can cut our own camera moves short. Wait until the
  // interruption has started, let it finish, then complete what was left.
  const later = () => {
    clearTimeout(timer)
    timer = setTimeout(settle)
  }
  const watch = () => {
    map.off('moveend', later)
    map.once('moveend', later)
  }
  const drifted = () => {
    const now = map.getPadding()
    return !!applied && sides.some(side => Math.abs((now[side] ?? 0) - applied![side]) > 0.5)
  }
  const settle = () => {
    if (disposed) return
    if (map.isMoving()) {
      watch()
      return
    }
    const level = tilted || (Math.abs(map.getPitch()) < 0.01 && Math.abs(map.getBearing()) < 0.01)
    if (level && !drifted()) return
    watch()
    map.easeTo({ ...(!level && angle()), padding: applied, duration: level ? 200 : 500 })
  }

  const padding = () => {
    const origin = map.getContainer().getBoundingClientRect()
    const rect = frame.getBoundingClientRect()
    return {
      top: Math.max(0, Math.round(rect.top - origin.top)),
      bottom: Math.max(0, Math.round(origin.bottom - rect.bottom)),
      left: Math.max(0, Math.round(rect.left - origin.left)),
      right: Math.max(0, Math.round(origin.right - rect.right)),
    }
  }
  const fit = (duration: number) => {
    const { width, height } = frame.getBoundingClientRect()
    const narrow = width < height && width < 550
    const bounds: LngLatBoundsLike = narrow && !includeEast
      ? [[7.81, 54.45], [12.87, 57.87]]
      : [[7.81, 54.45], [15.22, 57.87]]
    const camera = tilted ? map.cameraForBounds(bounds, { maxZoom: 8, bearing: angle().bearing }) : undefined
    if (!camera?.zoom) {
      map.fitBounds(bounds, { maxZoom: 8, duration, ...angle() })
      return
    }
    // The fit measures a flat map. Leaning back shortens it by about a third,
    // so move closer until the turned country fills the width instead.
    const scale = 512 * 2 ** camera.zoom / 360
    const turn = Math.abs(angle().bearing) * Math.PI / 180
    const across = 7.41 * scale * Math.cos(turn) + 3.42 / Math.cos(56.2 * Math.PI / 180) * scale * Math.sin(turn)
    const closer = Math.max(0, Math.min(0.45, Math.log2(width * 0.98 / across)))
    map.easeTo({ ...camera, ...angle(), zoom: camera.zoom + closer, duration })
  }
  let size = ''
  const resize = () => update(false)
  const update = (atOnce: boolean) => {
    // setPadding uses jumpTo, which would stop a flight to a selected marker
    // when a detail card changes the safe frame in the same rendering pass.
    if (map.isMoving()) {
      map.once('moveend', resize)
      return
    }
    const el = map.getContainer()
    const rect = frame.getBoundingClientRect()
    if (!rect.width || !rect.height || !el.clientHeight || !el.clientWidth) return
    const next = padding(), old = applied
    applied = next
    const sameSize = size === el.clientWidth + 'x' + el.clientHeight
    size = el.clientWidth + 'x' + el.clientHeight
    // Slide along when a panel or a card opens. A resized window follows at once.
    if (atOnce || !sameSize || !old) {
      map.resize()
      map.setPadding(next)
      if (overview) fit(0)
      return
    }
    if (sides.every(side => next[side] === old[side])) return
    if (overview) travel(320)
    else if (route) travel(320, route)
    else {
      watch()
      map.easeTo({ ...camera(), padding: next, duration: 320 })
    }
  }
  const camera = () => ({ center: map.getCenter(), zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() })
  // To a fitted view while the padding also changes. The fit depends on the
  // final padding, so measure there first, then return and travel.
  const travel = (duration: number, aim = () => fit(0)) => {
    const from = { ...camera(), padding: { ...map.getPadding() } }
    map.setPadding(applied!)
    aim()
    const to = camera()
    map.jumpTo(from)
    watch()
    map.easeTo({ ...to, padding: applied, duration })
  }
  // The route on screen, refitted when its card opens or closes. Any other
  // movement of the map ends that.
  let route: (() => void) | undefined
  const leaveOverview = () => {
    overview = false
    route = undefined
  }
  const onMove = (e: { originalEvent?: unknown }) => { if (e.originalEvent) leaveOverview() }
  map.on('movestart', onMove)
  const observer = new ResizeObserver(resize)
  observer.observe(frame)
  gestures()
  resize()

  return {
    leaveOverview,
    angle,
    setTilt(next: boolean) {
      if (disposed || tilted === next) return
      tilted = next
      gestures()
      if (overview) {
        watch()
        fit(500)
      } else if (tilted) map.easeTo({ ...angle(), duration: 500 })
      else settle()
    },
    // Board selection changes the available map area in the same React
    // update. Apply its padding before MapLibre computes the first route fit.
    sync() {
      map.stop()
      update(true)
    },
    /** Fills the free area with a route, whatever cards opened a moment ago. */
    show(bounds: LngLatBoundsLike, maxZoom: number) {
      overview = false
      map.stop()
      applied = padding()
      route = () => {
        // Small phones cannot spare the margin that looks right on a desktop.
        const { width, height } = frame.getBoundingClientRect()
        const margin = Math.max(8, Math.min(26, Math.round(Math.min(width, height) * 0.08)))
        map.fitBounds(bounds, { padding: margin, maxZoom, duration: 0, linear: true })
      }
      travel(600, route)
    },
    /** The route's card was closed. Leave the view as it is. */
    release() { route = undefined },
    home() {
      route = undefined
      includeEast = true
      overview = true
      map.stop()
      if (drifted()) travel(450)
      else {
        watch()
        fit(450)
      }
    },
    dispose() {
      disposed = true
      clearTimeout(timer)
      map.off('moveend', later)
      observer.disconnect()
      map.off('movestart', onMove)
      map.off('moveend', resize)
    },
  }
}
