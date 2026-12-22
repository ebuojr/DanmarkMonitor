// Refresh the two checked-in map assets when the administrative boundaries change.
// Optional arguments are the mapshaper CLI file and a saved raw DAGI export.
import { execFileSync } from 'node:child_process'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const service = 'https://kort.vd.dk/server/rest/services/Grunddata/Danmarks_Administrative_Geografiske_Inddelinger/MapServer/7/query'
async function query(params) {
  const response = await fetch(service + '?' + new URLSearchParams(params), { signal: AbortSignal.timeout(60000) })
  if (!response.ok) throw Error('DAGI HTTP ' + response.status)
  const data = await response.json()
  if (!data.features || data.exceededTransferLimit) throw Error('Incomplete DAGI response')
  return data.features
}

async function currentFeatures() {
  // DAGI can publish next year's versions before they become effective.
  const now = Date.now()
  const records = await query({
    where: '1=1', outFields: 'ObjectID,UdenforKommuneInddeling,Virkningfra,Virkningtil',
    returnGeometry: 'false', f: 'json',
  })
  const ids = records.map(f => f.attributes)
    .filter(a => a.UdenforKommuneInddeling === 0 && a.Virkningfra <= now && (!a.Virkningtil || a.Virkningtil > now))
    .map(a => a.ObjectID)
  const features = []
  for (let i = 0; i < ids.length; i += 10) {
    features.push(...await query({
      objectIds: ids.slice(i, i + 10).join(','), outFields: 'KommuneKode,Navn',
      returnGeometry: 'true', outSR: '4326', f: 'geojson', geometryPrecision: '6',
    }))
  }
  return features
}

const cli = process.argv[2] ?? 'node_modules/mapshaper/bin/mapshaper'
const dir = await mkdtemp(join(tmpdir(), 'dm-dagi-'))
try {
  const raw = join(dir, 'raw.geojson')
  const quantized = join(dir, 'quantized.geojson')
  const reduced = join(dir, 'kommuner.geojson')
  const input = process.argv[3] ? await readFile(process.argv[3]) :
    JSON.stringify({ type: 'FeatureCollection', features: await currentFeatures() })
  await writeFile(raw, input)
  // Simplify shared arcs once, so neighbouring municipalities meet at every zoom.
  execFileSync(process.execPath, [cli, raw, '-rename-fields', 'code=KommuneKode,name=Navn',
    '-clean', '-simplify', 'dp', 'interval=110m', 'keep-shapes', '-filter-islands', 'min-area=0.005km2',
    '-sort', 'code', '-o', quantized, 'format=geojson', 'precision=0.0001'], { stdio: 'inherit' })
  // Quantization can collapse tiny coastal rings and introduce intersections.
  // Rebuild the topology after rounding, keeping exact repaired intersections.
  execFileSync(process.execPath, [cli, quantized, '-clean', '-sort', 'code',
    '-o', reduced, 'format=geojson'], { stdio: 'inherit' })
  const { features } = JSON.parse(await readFile(reduced, 'utf8'))
  const index = features.map(({ properties, geometry }) => {
    const { code, name } = properties
    if (!name || !Number.isInteger(code) || !['Polygon', 'MultiPolygon'].includes(geometry.type)) throw Error('Invalid area')
    const bounds = [180, 90, -180, -90]
    for (const [x, y] of geometry.coordinates.flat(geometry.type === 'Polygon' ? 1 : 2)) {
      if (!(x > 7 && x < 16 && y > 54 && y < 58)) throw Error('Invalid coordinates for ' + name)
      bounds[0] = Math.min(bounds[0], x)
      bounds[1] = Math.min(bounds[1], y)
      bounds[2] = Math.max(bounds[2], x)
      bounds[3] = Math.max(bounds[3], y)
    }
    return { code: String(code), name, bounds }
  })
  if (index.length !== 98 || new Set(index.map(r => r.code)).size !== 98) throw Error('Expected 98 municipalities')
  await mkdir('public/maps', { recursive: true })
  await writeFile('public/maps/kommuner.geojson', await readFile(reduced))
  await writeFile('lib/data/municipalities.json', '[\n  ' + index.map(r => JSON.stringify(r)).join(',\n  ') + '\n]\n')
} finally {
  await rm(dir, { recursive: true, force: true })
}
