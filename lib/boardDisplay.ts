import type { BoardSelection } from './flightNavigation'
import type { BoardFlight } from './types/flights'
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

export function expectedDay(flight: BoardFlight) {
  const date = estimatedDate(flight)
  return date && date !== flight.scheduledDate ? dateLabel(date) : ''
}

export function gateLabel({ airport, direction }: Pick<BoardSelection, 'airport' | 'direction'>) {
  return airport === 'AAR' && direction === 'A' ? 'Bagage' : 'Gate'
}
