const clock = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Copenhagen',
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
})

/** Danish wall time for display and calendar date queries only. */
export function danishTime(instant: number): string {
  return clock.format(instant).replace(' ', 'T')
}

/** Resolve a local time in modern Denmark. The autumn 02:xx occurs twice. */
export function danishInstant(local: string, latest = Infinity): number {
  const wall = Date.parse(local + 'Z')
  if (!Number.isFinite(wall)) return NaN
  for (const offset of [1, 2]) {
    const instant = wall - offset * 3_600_000
    if (instant <= latest && danishTime(instant) === local) return instant
  }
  return NaN
}
