/** Safari on iPhone floats its bars over the page, but only scrolled page
 * content shows behind them. Fixed elements stop at the bars, and so does a
 * page at the very top. The map therefore continues above and below the
 * visible area, and the page rests scrolled down by the same distance.
 *
 * Safari also remembers the colour of a full-screen fixed element and paints
 * its bars with it from then on. An iPhone therefore keeps this layout even
 * while there is no room behind the bars, as halfway through a rotation.
 *
 * Returns the distance, or null on other devices. It also runs as an inline
 * script, so it must not use anything outside its own body. */
export function placePage(top?: number): number | null {
  // Only WebKit on iOS knows this property. An iPad has no floating bars.
  const iphone = typeof CSS !== 'undefined' && CSS.supports('-webkit-touch-callout', 'none')
    && Math.min(screen.width, screen.height) < 500
  if (!iphone) return null
  // iOS reports the screen as if held upright, whichever way it is turned.
  const height = window.innerWidth > window.innerHeight
    ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height)
  const bleed = Math.max(0, Math.min(150, height - window.innerHeight))
  const root = document.documentElement
  root.setAttribute('data-iphone', '')
  root.style.setProperty('--bleed', bleed + 'px')
  root.style.setProperty('--page-top', Math.round(top ?? bleed) + 'px')
  root.style.setProperty('--page-height', window.innerHeight + 2 * bleed + 'px')
  return bleed
}

/** Safari decides at the first paint whether the page may show behind its bars,
 * so this has to run before React. `useVisibleViewport` keeps it up to date. */
export const placePageScript = `(() => {
  const bleed = (${placePage})()
  if (bleed === null) return
  const rest = () => scrollTo({ top: bleed, behavior: 'instant' })
  rest()
  addEventListener('DOMContentLoaded', rest, { once: true })
  addEventListener('load', () => requestAnimationFrame(rest), { once: true })
})()`
