import { danishInstant, danishTime } from '@/lib/api/copenhagen'

// A constant-rate model over real elapsed time. The Danish day can run
// for 23 or 25 hours. No rate is inferred from suppressed observations.
export function counterWindow(period: string, now: number, yearly: boolean) {
  const match = /^(\d{4})(?:K([1-4]))?$/.exec(period)
  if (!match || !Number.isFinite(now)) return null
  const year = Number(match[1]), month = match[2] ? Number(match[2]) * 3 : 12
  const boundary = (offset: number) => {
    const date = new Date(Date.UTC(year, month + offset, 1)).toISOString().slice(0, 10)
    return danishInstant(date + 'T00:00:00')
  }
  const end = boundary(0)
  const duration = end - boundary(-12)
  // Stop extrapolating after two more reporting intervals.
  if (now < end || now >= boundary(match[2] ? 6 : 24)) return null
  const local = danishTime(now)
  const start = danishInstant((yearly ? local.slice(0, 4) + '-01-01' : local.slice(0, 10)) + 'T00:00:00')
  return { elapsed: now - start, duration, clock: local.slice(11) }
}

export function estimateCount(total: number | null | undefined, window: ReturnType<typeof counterWindow>) {
  if (!window || total == null || !Number.isFinite(total) || total < 0) return null
  const expected = window.elapsed / window.duration * total
  return { count: Math.floor(expected), progress: expected % 1 }
}
