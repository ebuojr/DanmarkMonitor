import type { Journey, JourneyStop, Vehicle, VehicleData, VehicleType } from '@/lib/types/transport'
import { danishTime } from '@/lib/api/copenhagen'

// Rejseplanen's modern HAFAS mgate endpoint. Unlike the old livemap feed
// (positional arrays, latin1, index-guessing) this returns typed UTF-8 JSON
// and exposes a `jid` per vehicle that resolves to a full journey (stops,
// realtime delays, route polyline) via JourneyDetails.
const MGATE_URL = 'https://www.rejseplanen.dk/bin/iphone.exe'
// Rejseplanen's public web-client token, extracted from their publicly served
// hafas_webapp_config.js — it ships to every browser visiting rejseplanen.dk
// and is not a secret.
const AID = 'j1sa92pcj72ksh0-web'

// Bounding box covering all of Denmark (WGS84 * 1e6), same convention as the
// old livemap module.
const DENMARK_BBOX = {
  minx: 3262939,
  maxx: 17325439,
  miny: 54175296,
  maxy: 58162010,
}

export interface ViewportBbox {
  minLon: number
  maxLon: number
  minLat: number
  maxLat: number
}

interface MgateProdCtx {
  catOutL?: string
}

interface MgateProd {
  name?: string
  nameS?: string
  cls?: number
  prodCtx?: MgateProdCtx
}

interface MgateLoc {
  name?: string
  crd?: { x: number; y: number }
}

interface MgatePoly {
  crdEncYX?: string
}

interface MgateCommon {
  prodL?: MgateProd[]
  locL?: MgateLoc[]
  polyL?: MgatePoly[]
}

interface MgateJny {
  jid?: string
  prodX?: number
  dirTxt?: string
  pos?: { x: number; y: number }
}

interface JourneyGeoPosRes {
  common?: MgateCommon
  jnyL?: MgateJny[]
}

interface MgateStop {
  locX?: number
  idx?: number
  dTimeS?: string
  dTimeR?: string
  aTimeS?: string
  aTimeR?: string
}

interface MgateJourney {
  prodX?: number
  dirTxt?: string
  stopL?: MgateStop[]
  polyG?: { polyXL?: number[] }
}

interface JourneyDetailsRes {
  common?: MgateCommon
  journey?: MgateJourney
}

interface MgateEnvelope {
  err?: string
  svcResL?: { err?: string; res?: unknown }[]
}

async function callMgate(meth: string, req: unknown): Promise<unknown> {
  const res = await fetch(MGATE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      auth: { aid: AID, type: 'AID' },
      client: { id: 'DK', type: 'WEB', name: 'webapp' },
      ver: '1.24',
      lang: 'dan',
      svcReqL: [{ meth, req }],
    }),
    signal: AbortSignal.timeout(8000),
    cache: 'no-store',
  })

  if (!res.ok) throw new Error(`mgate ${meth} fetch failed: ${res.status}`)

  const json = (await res.json()) as MgateEnvelope
  if (json.err !== 'OK') throw new Error(`mgate ${meth} top-level err: ${json.err}`)
  const svc = json.svcResL?.[0]
  if (!svc || svc.err !== 'OK') throw new Error(`mgate ${meth} svc err: ${svc?.err}`)
  return svc.res
}

// Standard encoded polyline, precision 5 (verified: decodes exactly to a
// journey's first-stop coordinates).
export function decodePolyline(str: string): [number, number][] {
  let idx = 0
  let lat = 0
  let lon = 0
  const out: [number, number][] = []
  while (idx < str.length) {
    let b: number
    let shift = 0
    let result = 0
    do {
      b = str.charCodeAt(idx++) - 63
      result |= (b & 31) << shift
      shift += 5
    } while (b >= 32)
    lat += result & 1 ? ~(result >> 1) : result >> 1
    shift = 0
    result = 0
    do {
      b = str.charCodeAt(idx++) - 63
      result |= (b & 31) << shift
      shift += 5
    } while (b >= 32)
    lon += result & 1 ? ~(result >> 1) : result >> 1
    out.push([lon / 1e5, lat / 1e5])
  }
  return out
}

// Product-class -> vehicle type, sampled live against JourneyGeoPos over all
// Denmark and two Copenhagen-area bboxes (2026-07-12): cls 1/2 = IC/ICL
// (Lyntog), cls 4 = Re/RA (regional), cls 8 = Lokalbane (private regional
// railway), cls 16 = S-tog, cls 32/64/128 = Bus/Bybus/X Bus/Ekspresbus/
// Havnebus. Copenhagen Metro did not appear in the sampled live-position
// feed (its driverless trains may not be position-tracked by this endpoint);
// catOutL/name-prefix fallback below covers it if it ever does.
const CLS_TYPE: Record<number, VehicleType> = {
  1: 'ic',
  2: 'ic',
  4: 'regional',
  8: 'regional',
  16: 'stog',
  32: 'bus',
  64: 'bus',
  128: 'bus',
  512: 'ferry',
}

export function classify(prod: MgateProd): VehicleType {
  // Replacement buses can carry the product class of the train they replace.
  if (/^togbus\b/i.test(prod.name?.trim() ?? '')) return 'bus'
  const cls = prod.cls
  if (cls !== undefined && CLS_TYPE[cls]) return CLS_TYPE[cls]

  const catOutL = (prod.prodCtx?.catOutL ?? '').toLowerCase()
  const name = (prod.name ?? '').trim()
  if (catOutL.includes('metro') || /^m\d/i.test(name)) return 'metro'
  if (catOutL.includes('s-tog') || catOutL.includes('stog')) return 'stog'
  if (catOutL === 'ic' || catOutL === 'icl' || name.startsWith('IC') || name.startsWith('Lyn')) return 'ic'
  if (catOutL.includes('re') || catOutL.includes('lokalbane') || name.startsWith('Re')) return 'regional'
  if (catOutL.includes('bus')) return 'bus'
  if (catOutL.includes('færge')) return 'ferry'
  return 'other'
}

function toLonLat(pos: { x: number; y: number }): [number, number] {
  return [pos.x / 1_000_000, pos.y / 1_000_000]
}

// Product-class masks for the two JourneyGeoPos requests. A single
// all-products request capped at maxJny gets saturated by the dense
// Copenhagen bus/metro cluster, crowding out the sparse country-wide trains
// (the "no trains in Jylland" failure mode) — so rail gets its own request.
// The handful of ferries would be crowded out by buses in the same way.
// Disjoint by construction: 31 + 480 + 512 = 1023.
const PROD_RAIL = 31 // cls 1+2+4+8+16: IC/ICL, regional, lokalbane, S-tog
const PROD_ROAD = 480 // bus classes 32/64/128 + flexible services 256
const PROD_FERRY = 512
const MAX_JNY_PER_REQUEST = 500

async function fetchGeoPos(
  bbox: { minx: number; maxx: number; miny: number; maxy: number },
  prodValue: number
): Promise<{ vehicles: Vehicle[]; capped: boolean }> {
  const res = (await callMgate('JourneyGeoPos', {
    rect: { llCrd: { x: bbox.minx, y: bbox.miny }, urCrd: { x: bbox.maxx, y: bbox.maxy } },
    maxJny: MAX_JNY_PER_REQUEST,
    onlyRT: false,
    trainPosMode: 'CALC',
    jnyFltrL: [{ type: 'PROD', mode: 'INC', value: prodValue }],
  })) as JourneyGeoPosRes

  // prodX indexes into THIS response's prodL, so vehicles must be fully
  // mapped per-response before results from the two requests are merged.
  const prodL = res.common?.prodL
  const jnyL = res.jnyL
  if (!Array.isArray(prodL) || !Array.isArray(jnyL)) throw new Error('Invalid HAFAS positions')

  const vehicles = jnyL
    .filter((jny) => jny.jid && jny.pos)
    .map((jny): Vehicle | null => {
      const prod = jny.prodX !== undefined ? prodL[jny.prodX] : undefined
      if (!prod || !jny.pos || !jny.jid) return null
      const [lon, lat] = toLonLat(jny.pos)
      return {
        id: jny.jid,
        jid: jny.jid,
        name: prod.name ?? '',
        type: classify(prod),
        destination: jny.dirTxt ?? '',
        lon,
        lat,
      }
    })
    .filter((v): v is Vehicle => v !== null)
  return { vehicles, capped: jnyL.length >= MAX_JNY_PER_REQUEST }
}

export async function fetchVehiclePositions(viewport?: ViewportBbox): Promise<VehicleData> {
  const bbox = viewport
    ? {
        minx: Math.round(viewport.minLon * 1_000_000),
        maxx: Math.round(viewport.maxLon * 1_000_000),
        miny: Math.round(viewport.minLat * 1_000_000),
        maxy: Math.round(viewport.maxLat * 1_000_000),
      }
    : DENMARK_BBOX

  const [rail, road, ferry] = await Promise.allSettled([
    fetchGeoPos(bbox, PROD_RAIL),
    fetchGeoPos(bbox, PROD_ROAD),
    fetchGeoPos(bbox, PROD_FERRY),
  ])
  if (rail.status === 'rejected' && road.status === 'rejected' && ferry.status === 'rejected') throw rail.reason

  // jid-dedupe (rail wins) — the PROD masks are disjoint so overlap should
  // not occur, but a Map merge makes that a guarantee rather than a hope.
  const byJid = new Map<string, Vehicle>()
  let capped = false
  for (const result of [rail, road, ferry]) {
    if (result.status !== 'fulfilled') continue
    capped ||= result.value.capped
    for (const v of result.value.vehicles) {
      if (!byJid.has(v.jid)) byJid.set(v.jid, v)
    }
  }

  return {
    vehicles: [...byJid.values()].filter((v) => v.lat > 54 && v.lat < 58 && v.lon > 5 && v.lon < 16),
    railAvailable: rail.status === 'fulfilled',
    roadAvailable: road.status === 'fulfilled',
    partial: [rail, road, ferry].some(result => result.status === 'rejected'),
    capped,
    updatedAt: new Date().toISOString(),
  }
}

// ── Disruptions / traffic messages (HAFAS HIM) ─────────────────────────────
// HimSearch returns free-text service messages ("Linje 2A kører en anden
// rute…") with head/text, the operating company, product class and a
// start/end validity period. Same public web `aid` as the position feed.
export interface Disruption {
  id: string
  head: string
  text: string
  company: string
  /** HAFAS product class of the affected line (32 = bus, 16 = S-tog, …). */
  type: VehicleType
  /** Lower = more important in HAFAS; surfaced so the UI can sort/emphasize. */
  priority: number
  /** Validity window as "YYYY-MM-DD" strings (undefined when unbounded/absent). */
  start?: string
  end?: string
}

interface MgateHimMsg {
  hid?: string
  head?: string
  text?: string
  comp?: string
  prod?: number
  prio?: number
  act?: boolean
  sDate?: string
  eDate?: string
  sTime?: string
  eTime?: string
}

interface HimSearchRes {
  msgL?: MgateHimMsg[]
}

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  aelig: 'æ', oslash: 'ø', aring: 'å', AElig: 'Æ', Oslash: 'Ø', Aring: 'Å',
}

// HIM mixes plain text with HTML line breaks and links. Keep only the
// visible words, including link captions, and render them as ordinary text.
function messageText(value?: string): string {
  return (value ?? '')
    .replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (whole, entity: string) => {
      if (!entity.startsWith('#')) return Object.hasOwn(ENTITIES, entity) ? ENTITIES[entity] : whole
      const code = /^#x/i.test(entity) ? parseInt(entity.slice(2), 16) : Number(entity.slice(1))
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole
    })
    .replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<\/?[a-z](?:[^<>"']|"[^"]*"|'[^']*')*>/gi, ' ')
    .replace(/\s+/g, ' ').replace(/ ([.,;:!?])/g, '$1').trim()
}

// "YYYYMMDD" -> "YYYY-MM-DD"; anything else -> undefined.
function formatDate(raw: string | undefined): string | undefined {
  if (!raw || raw.length < 8) return undefined
  return `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`
}

// prod is a single-product BITMASK on HIM messages (unlike the vehicle feed's
// prodX index), so map by the highest set class via the same CLS_TYPE table.
function classifyProd(prod: number | undefined): VehicleType {
  if (!prod) return 'other'
  for (const cls of [16, 8, 4, 2, 1, 512, 128, 64, 32]) {
    if (prod & cls) return CLS_TYPE[cls] ?? 'other'
  }
  return 'other'
}

async function fetchMessages(rail: boolean, maxNum: number) {
  const himFltrL = rail ? [{ type: 'PROD', mode: 'INC', value: String(PROD_RAIL) }] : []
  const res = (await callMgate('HimSearch', { himFltrL, maxNum })) as HimSearchRes
  if (!Array.isArray(res.msgL)) throw new Error('Invalid HAFAS messages')
  return res.msgL
}

export async function fetchDisruptions(maxNum = 60) {
  // The unfiltered result can be filled entirely by one bus company.
  const results = await Promise.allSettled([fetchMessages(true, maxNum), fetchMessages(false, maxNum)])
  const sources = results.flatMap((r) => r.status === 'fulfilled' ? [r.value] : [])
  if (!sources.length) throw new Error('HAFAS messages unavailable')
  const now = danishTime(Date.now()).replace(/\D/g, '')
  const messages = sources.flat()
    .filter((m) => m.act !== false && (m.head || m.text))
    .filter((m) => !m.sDate || m.sDate + (m.sTime || '000000') <= now)
    .filter((m) => !m.eDate || m.eDate + (m.eTime || '235959') >= now)
    .map((m): Disruption => {
      const text = messageText(m.text)
      const head = messageText(m.head) || text
      const company = messageText(m.comp)
      return {
        id: m.hid ?? `${head}-${m.sDate ?? ''}`,
        head, text, company,
        type: /\bbus\b/i.test(company) ? 'bus' : classifyProd(m.prod),
        priority: m.prio ?? 999,
        start: formatDate(m.sDate),
        end: formatDate(m.eDate),
      }
    })
    .filter((m) => m.head)
    // Rail first (most impactful), then by HAFAS priority.
    .sort((a, b) => {
      const rail = (t: VehicleType) => (t === 'ic' || t === 'regional' || t === 'stog' ? 0 : 1)
      return rail(a.type) - rail(b.type) || a.priority - b.priority
    })
  const disruptions = [...new Map(messages.map((m) => [m.id, m])).values()]
  return { disruptions, partial: sources.length < results.length, capped: sources.some((s) => s.length >= maxNum) }
}

// "HHMMSS" (possibly with a day-offset prefix, length 8) -> "HH:MM" from the
// last 6 chars.
function formatTime(raw: string | undefined): string | undefined {
  if (!raw) return undefined
  const t = raw.slice(-6)
  if (t.length < 4) return undefined
  return `${t.slice(0, 2)}:${t.slice(2, 4)}`
}

// Whole minutes between realtime and scheduled variants of the same field.
function delayMinutes(realtime: string | undefined, scheduled: string | undefined): number | undefined {
  if (!realtime || !scheduled) return undefined
  const toSeconds = (raw: string) => {
    const t = raw.slice(-6)
    if (!/^(?:\d{2})?\d{6}$/.test(raw)) return null
    const days = raw.length === 8 ? Number(raw.slice(0, 2)) : 0
    return days * 86_400 + Number(t.slice(0, 2)) * 3600 + Number(t.slice(2, 4)) * 60 + Number(t.slice(4, 6))
  }
  const r = toSeconds(realtime)
  const s = toSeconds(scheduled)
  if (r === null || s === null) return undefined
  return Math.round((r - s) / 60)
}

export async function fetchJourney(jid: string): Promise<Journey> {
  const res = (await callMgate('JourneyDetails', { jid, getPolyline: true })) as JourneyDetailsRes

  const journey = res.journey ?? {}
  const common = res.common ?? {}
  const prodL = common.prodL ?? []
  const locL = common.locL ?? []
  const polyL = common.polyL ?? []

  const prod = journey.prodX !== undefined ? prodL[journey.prodX] : undefined
  const stopL = journey.stopL ?? []

  const stops: JourneyStop[] = stopL
    .map((stop): JourneyStop | null => {
      const loc = stop.locX !== undefined ? locL[stop.locX] : undefined
      if (!loc?.crd) return null
      const dep = formatTime(stop.dTimeR ?? stop.dTimeS)
      const arr = formatTime(stop.aTimeR ?? stop.aTimeS)
      const delayMin =
        delayMinutes(stop.dTimeR, stop.dTimeS) ?? delayMinutes(stop.aTimeR, stop.aTimeS) ?? undefined
      return {
        name: loc.name ?? '',
        lon: loc.crd.x / 1_000_000,
        lat: loc.crd.y / 1_000_000,
        arr,
        dep,
        delayMin,
      }
    })
    .filter((s): s is JourneyStop => s !== null)

  const polyIdx = journey.polyG?.polyXL?.[0]
  if (!stops.length) throw new Error('Journey has no usable stops')
  const enc = polyIdx !== undefined ? polyL[polyIdx]?.crdEncYX : undefined
  const line: [number, number][] = enc
    ? decodePolyline(enc)
    : stops.map((s): [number, number] => [s.lon, s.lat])

  const destination = journey.dirTxt ?? stops[stops.length - 1]?.name ?? ''

  return {
    name: prod?.name ?? '',
    destination,
    stops,
    line,
  }
}
