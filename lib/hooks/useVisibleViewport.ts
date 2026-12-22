import { useLayoutEffect } from 'react'

// The iPhone keyboard, browser bars and embedded browser chrome can change
// the visible area without resizing the CSS layout viewport. Update the map
// and portalled sheets together without a React render on every scroll.
export function useVisibleViewport() {
  useLayoutEffect(() => {
    const root = document.documentElement
    const viewport = window.visualViewport
    let frame = 0
    const measure = () => {
      // Leave browser magnification alone when the user has pinch-zoomed.
      if (viewport && Math.abs(viewport.scale - 1) > .01) return
      const height = Math.floor(Math.min(
        window.innerHeight, root.clientHeight, viewport?.height ?? Infinity,
      ))
      if (height <= 0) return
      const top = Math.max(0, Math.min(viewport?.offsetTop ?? 0, window.innerHeight - height))
      root.style.setProperty('--visible-height', height + 'px')
      root.style.setProperty('--visible-top', Math.round(top) + 'px')
    }
    const schedule = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(measure)
    }
    measure()
    viewport?.addEventListener('resize', schedule)
    viewport?.addEventListener('scroll', schedule)
    window.addEventListener('resize', schedule)
    window.addEventListener('pageshow', schedule)
    return () => {
      cancelAnimationFrame(frame)
      viewport?.removeEventListener('resize', schedule)
      viewport?.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      window.removeEventListener('pageshow', schedule)
      root.style.removeProperty('--visible-height')
      root.style.removeProperty('--visible-top')
    }
  }, [])
}
