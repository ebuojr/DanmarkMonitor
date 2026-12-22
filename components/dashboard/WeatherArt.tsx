'use client'

import { useEffect, useRef } from 'react'
import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudSnow, CloudSun, Moon, Sun, Thermometer } from 'lucide-react'
import { describeWeather } from '@/lib/forecast'
import { useLocale } from '@/components/LocaleProvider'

export function WeatherSymbol({ symbol = '', size = 25 }: { symbol?: string; size?: number }) {
  const name = describeWeather(symbol, useLocale())
  const night = symbol.endsWith('_night')
  const Icon = !name ? Thermometer : symbol.includes('thunder') ? CloudLightning
    : symbol.includes('snow') || symbol.includes('sleet') ? CloudSnow
    : symbol.includes('lightrain') ? CloudDrizzle : symbol.includes('rain') ? CloudRain
    : symbol.startsWith('fog') ? CloudFog : symbol.startsWith('clearsky') ? night ? Moon : Sun
    : symbol.startsWith('cloudy') ? Cloud : night ? CloudMoon : CloudSun
  return <Icon size={size} strokeWidth={1.6} role={name ? 'img' : undefined} aria-label={name || undefined} aria-hidden={!name} />
}

function drawField(ctx: CanvasRenderingContext2D, width: number, height: number, progress: number) {
  ctx.clearRect(0, 0, width, height)
  const columns = Math.max(50, Math.ceil(width / 4))
  const rows = width > 500 ? 49 : 34
  const phase = progress * Math.PI * 2
  // Project a receding grid into a shallow arc. Foreground traces spread
  // apart, while the finest cobalt lines merge into a distant horizon.
  for (let row = 0; row < rows; row++) {
    const d = row / (rows - 1)
    const depth = d * d * .85 + d * .15
    const stretch = 1 + depth * 2.45
    const red = row > rows * .31 && (row % 4 === 1 || d > .81)
    ctx.fillStyle = red ? '#ff1a1a' : '#0055ff'
    ctx.globalAlpha = (red ? .68 : .54) * (1 - .5 * depth)
    for (let col = 0; col <= columns; col++) {
      const t = (col + d * 1.8) / columns
      const u = 1 - t * stretch
      if (u < -.01) break
      const x = width * u
      const arc = .024 + .275 * (1 - u) ** 2
      const wave = .021 * Math.sin(6 * u - phase + 1.8 * d)
      const y = height * (arc + depth * (1.09 - u * 1.06 + wave))
      if (y > height || x > width) continue
      const offset = (row * 17 + col * 29) % 37
      if (d > .33 && offset < d * 11) continue
      const w = .95 + d * 1.55
      ctx.fillRect(x, y, w, .75 + .47 * d)
    }
  }
  ctx.globalAlpha = 1
}

// A single, short movement when the weather card becomes visible. The final
// frame is static, including for people who prefer reduced motion.
export function Horizon() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const el = ref.current
    const ctx = el?.getContext('2d')
    if (!el || !ctx) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    const redraw = () => {
      cancelAnimationFrame(frame)
      const width = el.clientWidth, height = el.clientHeight
      if (!width || !height) return
      const ratio = Math.min(2, window.devicePixelRatio || 1)
      el.width = Math.round(width * ratio)
      el.height = Math.round(height * ratio)
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      const start = performance.now()
      let last = 0
      function draw(t: number) {
        const progress = reduced.matches ? 1 : Math.min(1, (t - start) / 4200)
        if (!last || t - last > 48 || progress === 1) {
          drawField(ctx!, width, height, progress)
          last = t
        }
        if (progress < 1) frame = requestAnimationFrame(draw)
      }
      draw(start)
    }
    const observer = new ResizeObserver(redraw)
    observer.observe(el)
    reduced.addEventListener('change', redraw)
    return () => {
      observer.disconnect()
      reduced.removeEventListener('change', redraw)
      cancelAnimationFrame(frame)
    }
  }, [])
  return <canvas className="horizon" ref={ref} aria-hidden="true" />
}
