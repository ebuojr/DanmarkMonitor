// Turns raw AIS reports into short hourly tracks. Kept apart from the
// download so the rules can be tested.

const STEP = 180 // seconds between kept positions under way
const REST = 840 // and at rest, below the 20 minutes the map treats as a gap
const BOX = { west: 6, east: 16.5, south: 53.9, north: 58.6 }
const kinds = {
  Passenger: 'passenger', HSC: 'passenger', Cargo: 'cargo', Tanker: 'tanker', Fishing: 'fishing',
  Tug: 'service', Towing: 'service', 'Towing long/wide': 'service', Pilot: 'service', SAR: 'service', Dredging: 'service',
  'Port tender': 'service', 'Law enforcement': 'service', Diving: 'service', 'Anti-pollution': 'service',
}
// Private boats say more about people than about traffic.
const skipped = new Set(['Pleasure', 'Sailing', 'Military'])
const clean = value => !value || /^(unknown|undefined)$/i.test(value.trim()) ? '' : value.trim().replace(/\s+/g, ' ')

export function createReducer(date) {
  const day = date.split('-').reverse().join('/')
  const ships = new Map()
  const excluded = new Set()
  let lines = 0
  return {
    line(text) {
      if (text.charCodeAt(0) === 35) return // header
      lines++
      const c = text.replace(/\r$/, '').split(',')
      if (!c[0].startsWith(day)) return
      const second = +c[0].slice(11, 13) * 3600 + +c[0].slice(14, 16) * 60 + +c[0].slice(17, 19)
      const mmsi = c[2], lat = +c[3], lon = +c[4]
      // One such report rules a vessel out all day, wherever it was sent from.
      if (skipped.has(clean(c[13]))) {
        excluded.add(mmsi)
        ships.delete(mmsi)
      }
      if (c[1] !== 'Class A' || excluded.has(mmsi)) return
      if (!/^[2-7]\d{8}$/.test(mmsi) || !(second >= 0 && second < 86400)) return
      if (!c[3] || !c[4] || !(lon >= BOX.west && lon <= BOX.east && lat >= BOX.south && lat <= BOX.north)) return
      let ship = ships.get(mmsi)
      if (!ship) ships.set(mmsi, ship = { name: '', type: '', length: 0, to: '', track: [], last: -Infinity })
      if (!ship.name) ship.name = clean(c[12])
      if (!ship.type) ship.type = clean(c[13])
      // The longest ships afloat are 400 metres. Anything above is a typing error.
      if (!ship.length && +c[16] <= 400) ship.length = Math.round(+c[16]) || 0
      const to = clean(c[19])
      if (to) ship.to = to
      if (second - ship.last < STEP) return
      const resting = +c[7] < 0.7 && ship.track.length > 0 && ship.track.at(-1)[3] < 0.7
      if (resting && second - ship.last < REST) return
      // A position nobody could sail to is a transmission error.
      const previous = ship.track.at(-1)
      if (previous) {
        const km = Math.hypot((lon - previous[1]) * 62, (lat - previous[2]) * 111)
        if (km / ((second - previous[0]) / 3600) > 110) return
      }
      ship.last = second
      ship.track.push([second, Math.round(lon * 1e4) / 1e4, Math.round(lat * 1e4) / 1e4, Math.round((+c[7] || 0) * 10) / 10])
    },
    finish() {
      const kept = [...ships].filter(([, s]) => s.name && s.track.length > 1)
        .sort(([, a], [, b]) => b.length - a.length)
      const hours = Array.from({ length: 24 }, (_, hour) => {
        const start = hour * 3600, end = start + 3600
        return kept.flatMap(([, s], id) => {
          // Neighbours on both sides let movement continue across the hour. The
          // second one before it gives the course of a ship that then goes quiet.
          const from = s.track.findLastIndex(p => p[0] <= start), to = s.track.findIndex(p => p[0] >= end)
          const track = s.track.slice(Math.max(0, from - 1), to < 0 ? undefined : to + 1)
            .filter(p => p[0] > start - 7200 && p[0] < end + 7200)
          if (!track.some(p => p[0] >= start - 1200 && p[0] < end)) return []
          return [{ id, name: s.name, type: kinds[s.type] ?? 'other', length: s.length, to: s.to, track: track.flat() }]
        })
      })
      return { hours, ships: kept.length, lines }
    },
  }
}
