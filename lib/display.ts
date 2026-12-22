const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Copenhagen', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})
const calendar = new Intl.DateTimeFormat('da-DK', {
  timeZone: 'Europe/Copenhagen', day: 'numeric', month: 'short',
})

export function timeLabel(date?: string | number) {
  if (date == null) return '–'
  const d = new Date(date)
  return Number.isFinite(d.getTime()) ? clock.format(d) : '–'
}

export function dateLabel(date: string | number) {
  const d = new Date(date)
  return Number.isFinite(d.getTime()) ? calendar.format(d) : ''
}

const longDay = new Intl.DateTimeFormat('da-DK', { timeZone: 'Europe/Copenhagen', weekday: 'long', day: 'numeric', month: 'long' })

/** "I dag", "I går" or the full date, by the calendar in Copenhagen. */
export function dayLabel(date: string | number, now: string | number) {
  const day = calendar.format(new Date(date))
  if (day === calendar.format(new Date(now))) return 'I dag'
  // Noon the day before, so a change to or from summer time cannot skip a day.
  const hour = Number(clock.format(new Date(now)).slice(0, 2))
  if (day === calendar.format(new Date(now).getTime() - (hour + 12) * 3_600_000)) return 'I går'
  const text = longDay.format(new Date(date))
  return text[0].toUpperCase() + text.slice(1)
}

export function formatNumber(value: number | null | undefined, decimals = 0) {
  return value == null || !Number.isFinite(value)
    ? '–'
    : value.toLocaleString('da-DK', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
}
