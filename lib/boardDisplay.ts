import type { BoardSelection } from './flightNavigation'
import type { BoardFlight } from './types/flights'
import type { Locale } from '@/lib/i18n/locale'
import { dateLabel, timeLabel } from '@/lib/display'
import { estimatedDate } from '@/lib/api/board-time'

export function boardKey({ airport, direction, flight }: BoardSelection) {
  // Estimates and gates can change. Keep the same scheduled occurrence selected.
  return [airport, direction, flight.scheduledDate, flight.scheduled, flight.flightNo, flight.city].join('|')
}

export function localTime(value: string) {
  if (!value) return '–'
  if (!value.includes('T')) return value.replace('.', ':').padStart(5, '0')
  if (!/Z$|[+-]\d\d:\d\d$/.test(value)) return value.slice(11, 16)
  return timeLabel(value)
}

export function expectedDay(flight: BoardFlight, locale: Locale = 'da') {
  const date = estimatedDate(flight)
  return date && date !== flight.scheduledDate ? dateLabel(date, locale) : ''
}

export function gateLabel({ airport, direction }: Pick<BoardSelection, 'airport' | 'direction'>, locale: Locale = 'da') {
  if (direction === 'A' && airport === 'AAL') return locale === 'en' ? 'Hall' : 'Hal'
  if (airport !== 'AAR' || direction !== 'A') return 'Gate'
  return locale === 'en' ? 'Baggage' : 'Bagage'
}
