import { useLayoutEffect } from 'react'
import { placePage } from '@/lib/safariBars'

const isTyping = () => !!document.activeElement?.matches('input:not([type=range]), textarea')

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
      // Safari may scroll the page to reveal a field above the keyboard.
      // Follow it then, and return to the resting place afterwards.
      const typing = isTyping()
      const bleed = placePage(typing ? window.scrollY : undefined)
      // An iPhone held sideways hides its bars, but keeps reporting the
      // smaller client height that leaves room for them.
      const height = Math.floor(Math.min(
        window.innerHeight, bleed === null ? root.clientHeight : Infinity, viewport?.height ?? Infinity,
      ))
      if (height <= 0) return
      const top = Math.max(0, Math.min(viewport?.offsetTop ?? 0, window.innerHeight - height))
      root.style.setProperty('--visible-height', height + 'px')
      root.style.setProperty('--visible-top', Math.round(top) + 'px')
      if (bleed !== null && !typing && Math.abs(window.scrollY - bleed) > .5) window.scrollTo({ top: bleed, behavior: 'instant' })
    }
    const schedule = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(measure)
    }
    measure()
    viewport?.addEventListener('resize', schedule)
    viewport?.addEventListener('scroll', schedule)
    const events = ['resize', 'pageshow', 'scroll', 'focusout']
    for (const event of events) window.addEventListener(event, schedule)
    return () => {
      cancelAnimationFrame(frame)
      viewport?.removeEventListener('resize', schedule)
      viewport?.removeEventListener('scroll', schedule)
      for (const event of events) window.removeEventListener(event, schedule)
      root.removeAttribute('data-iphone')
      for (const name of ['--visible-height', '--visible-top', '--bleed', '--page-top', '--page-height']) {
        root.style.removeProperty(name)
      }
    }
  }, [])
}
