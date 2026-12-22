// Builds the ship replay from the Danish Maritime Authority's open AIS archive.
// One day is roughly 600 MB zipped. It is streamed and reduced on the fly, so
// nothing but the small hourly files in data/ships is written to disk.
//
//   npm run ships              newest published day
//   npm run ships 2026-12-19   a specific day
import { mkdir, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { Readable, Transform } from 'node:stream'
import { createInflateRaw } from 'node:zlib'
import { createReducer } from './ships-reduce.mjs'

// The archive's own address is plain HTTP. This one reaches the same files over TLS.
const bucket = 'https://s3.eu-central-1.amazonaws.com/aisdata.ais.dk/'
const target = new URL('../data/ships/', import.meta.url)

async function newest() {
  const month = new Date(Date.now() - 45 * 86_400_000).toISOString().slice(0, 7)
  const xml = await (await fetch(bucket + '?list-type=2&start-after=aisdk-' + month)).text()
  const days = [...xml.matchAll(/<Key>aisdk-(\d{4}-\d\d-\d\d)\.zip</g)].map(m => m[1]).sort()
  if (!days.length) throw new Error('No daily files listed in the AIS archive')
  return days.at(-1)
}

// The archive holds a single deflated CSV. Skip its local header and leave the
// trailing directory to the inflater, which stops at the end of the data.
function unzip() {
  let head = Buffer.alloc(0), started = false
  return new Transform({
    transform(chunk, _, done) {
      if (started) return done(null, chunk)
      head = Buffer.concat([head, chunk])
      if (head.length < 30) return done()
      if (head.readUInt32LE(0) !== 0x04034b50 || head.readUInt16LE(8) !== 8) return done(new Error('Unexpected zip format'))
      const start = 30 + head.readUInt16LE(26) + head.readUInt16LE(28)
      if (head.length < start) return done()
      started = true
      done(null, head.subarray(start))
    },
  })
}

const date = process.argv[2] ?? await newest()
if (!/^\d{4}-\d\d-\d\d$/.test(date)) throw new Error('Use a date such as 2026-12-19')
const response = await fetch(bucket + 'aisdk-' + date + '.zip')
if (!response.ok) throw new Error('AIS file for ' + date + ': HTTP ' + response.status)
const total = Number(response.headers.get('content-length'))
console.log('AIS ' + date + ' · ' + Math.round(total / 1e6) + ' MB')

let received = 0, shown = 0
const progress = new Transform({ transform(chunk, _, done) {
  received += chunk.length
  if (received / total > shown + 0.1) { shown = received / total; console.log(Math.round(shown * 100) + ' %') }
  done(null, chunk)
} })
const inflate = createInflateRaw()
const source = Readable.fromWeb(response.body)
for (const stream of [source, progress]) stream.on('error', error => inflate.destroy(error))
const zip = unzip().on('error', error => inflate.destroy(error))
source.pipe(progress).pipe(zip).pipe(inflate)

const reducer = createReducer(date)
let rest = ''
for await (const chunk of inflate.setEncoding('latin1')) {
  const text = rest + chunk
  const end = text.lastIndexOf('\n')
  let from = 0
  while (from < end) {
    const to = text.indexOf('\n', from)
    reducer.line(text.slice(from, to))
    from = to + 1
  }
  rest = text.slice(end + 1)
}
const { hours, ships, lines } = reducer.finish()
if (ships < 200) throw new Error('Only ' + ships + ' ships found, keeping the previous replay')

// Replace the old day only when the new one is complete.
const fresh = new URL('../data/ships-new/', import.meta.url)
await rm(fresh, { recursive: true, force: true })
await mkdir(fresh, { recursive: true })
let bytes = 0
for (const [hour, list] of hours.entries()) {
  const json = JSON.stringify({ date, hour, ships: list })
  bytes += json.length
  await writeFile(new URL(String(hour).padStart(2, '0') + '.json', fresh), json)
}
await rm(target, { recursive: true, force: true })
await rename(fresh, target)
console.log(lines + ' reports · ' + ships + ' ships · ' + (await readdir(target)).length + ' files · ' + Math.round(bytes / 1e6) + ' MB')
process.exit(0)
