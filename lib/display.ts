import type { Locale } from './i18n/locale'

const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Copenhagen', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})
const LANGUAGE = { da: 'da-DK', en: 'en-GB' } as const
function dateFormats(options: Intl.DateTimeFormatOptions) {
  const format = (locale: Locale) => new Intl.DateTimeFormat(LANGUAGE[locale], { timeZone: 'Europe/Copenhagen', ...options })
  return { da: format('da'), en: format('en') }
}
const calendar = dateFormats({ day: 'numeric', month: 'short' })

export function timeLabel(date?: string | number) {
  if (date == null) return '–'
  const d = new Date(date)
  return Number.isFinite(d.getTime()) ? clock.format(d) : '–'
}

export function dateLabel(date: string | number, locale: Locale = 'da') {
  const d = new Date(date)
  return Number.isFinite(d.getTime()) ? calendar[locale].format(d) : ''
}

const longDay = dateFormats({ weekday: 'long', day: 'numeric', month: 'long' })
const longDate = dateFormats({ dateStyle: 'long' })

const fullDate = dateFormats({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

/** "tirsdag den 22. december 2026" */
export function fullDateLabel(date: string | number, locale: Locale = 'da') {
  return fullDate[locale].format(new Date(date))
}

export function longDateLabel(date: string | number, locale: Locale = 'da') {
  return longDate[locale].format(new Date(date))
}

const NEAR_DAYS = { da: { today: 'I dag', yesterday: 'I går' }, en: { today: 'Today', yesterday: 'Yesterday' } } as const

export function isToday(date: string | number, now: string | number) {
  return calendar.da.format(new Date(date)) === calendar.da.format(new Date(now))
}

/** "I dag", "I går" or the full date, by the calendar in Copenhagen. */
export function dayLabel(date: string | number, now: string | number, locale: Locale = 'da') {
  const day = calendar.da.format(new Date(date))
  if (isToday(date, now)) return NEAR_DAYS[locale].today
  // Noon the day before, so a change to or from summer time cannot skip a day.
  const hour = Number(clock.format(new Date(now)).slice(0, 2))
  if (day === calendar.da.format(new Date(now).getTime() - (hour + 12) * 3_600_000)) return NEAR_DAYS[locale].yesterday
  const text = longDay[locale].format(new Date(date))
  return text[0].toUpperCase() + text.slice(1)
}

export function formatNumber(value: number | null | undefined, decimals = 0, locale: Locale = 'da') {
  return value == null || !Number.isFinite(value)
    ? '–'
    : value.toLocaleString(LANGUAGE[locale], { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
}
