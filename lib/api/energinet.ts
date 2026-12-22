import type { EnergyData } from '@/lib/types/energy'
import { cacheFeed } from '@/lib/api/feed-cache'

const BASE_URL = 'https://api.energidataservice.dk'

interface PowerSystemRecord {
  Minutes1UTC: string
  CO2Emission: number | null
  SolarPower: number | null
  OffshoreWindPower: number | null
  OnshoreWindPower: number | null
  ProductionGe100MW: number | null
  ProductionLt100MW: number | null
  // Exchange sign convention confirmed 2026-07-12 against Energinet's own
  // dataset metadata (GET https://api.energidataservice.dk/meta/dataset/PowerSystemRightNow):
  // every Exchange_* column's `comment` field states "Positive values are
  // import ... negative values are export" (relative to the DK1/DK2/Bornholm
  // side of each pair). So positive = import INTO Denmark, negative = export
  // FROM Denmark.
  Exchange_Sum: number | null
  Exchange_DK1_DE: number | null
  Exchange_DK1_NL: number | null
  Exchange_DK1_GB: number | null
  Exchange_DK1_NO: number | null
  Exchange_DK1_SE: number | null
  Exchange_DK1_DK2: number | null
  Exchange_DK2_DE: number | null
  Exchange_DK2_SE: number | null
  Exchange_Bornholm_SE: number | null
}

export const fetchEnergyData = cacheFeed(60, async (): Promise<EnergyData> => {
  const res = await fetch(
    `${BASE_URL}/dataset/PowerSystemRightNow?limit=5&sort=Minutes1UTC%20desc`,
    { cache: 'no-store', signal: AbortSignal.timeout(5000) }
  )

  if (!res.ok) throw new Error(`Energinet fetch failed: ${res.status}`)

  const { records } = await res.json() as { records: PowerSystemRecord[] }
  // The newest minute can be incomplete. Never add missing MW as zero or
  // combine readings from different minutes to manufacture a complete row.
  const now = Date.now()
  const r = records.find((row) => {
    const age = now - Date.parse(row.Minutes1UTC + 'Z')
    return age >= -60_000 && age <= 10 * 60_000 && [
      row.OffshoreWindPower, row.OnshoreWindPower, row.SolarPower,
      row.ProductionLt100MW, row.ProductionGe100MW, row.Exchange_Sum, row.CO2Emission,
    ].every(Number.isFinite)
  })
  if (!r) throw new Error('Energinet: no recent complete power measurement')

  const windOffshore = r.OffshoreWindPower!
  const windOnshore = r.OnshoreWindPower!
  const wind = windOffshore + windOnshore
  const solar = r.SolarPower!
  const smallPlants = r.ProductionLt100MW!
  const largePlants = r.ProductionGe100MW!
  const total = wind + solar + smallPlants + largePlants

  if (total <= 0) throw new Error('Energinet: invalid national production')
  const renewablesPct = Math.round(((wind + solar) / total) * 100)

  // Per-neighbor flows: DK1_DK2 is an internal domestic transfer, not a
  // border flow. Pass through the national Exchange_Sum separately.
  const flowInputs: { label: string; mw: number | null }[] = [
    { label: 'DE', mw: sumNullable(r.Exchange_DK1_DE, r.Exchange_DK2_DE) },
    {
      label: 'SE',
      mw: sumNullable(r.Exchange_DK1_SE, r.Exchange_DK2_SE, r.Exchange_Bornholm_SE),
    },
    { label: 'NO', mw: r.Exchange_DK1_NO },
    { label: 'NL', mw: r.Exchange_DK1_NL },
    { label: 'GB', mw: r.Exchange_DK1_GB },
  ]

  const flows = flowInputs
    .filter((f): f is { label: string; mw: number } => Number.isFinite(f.mw))
    .map((f) => ({ label: f.label, mw: Math.round(f.mw) }))
    .sort((a, b) => Math.abs(b.mw) - Math.abs(a.mw))

  return {
    production: {
      wind: Math.round(wind),
      solar: Math.round(solar),
      smallPlants: Math.round(smallPlants),
      largePlants: Math.round(largePlants),
      // Retain the three old chart keys for consumers of the original API.
      bio: Math.round(smallPlants),
      thermal: Math.round(largePlants),
      hydro: 0,
      hydroAvailable: false,
      total: Math.round(total),
    },
    windOffshore: Math.round(windOffshore),
    windOnshore: Math.round(windOnshore),
    exchange: {
      sum: Math.round(r.Exchange_Sum!),
      flows,
    },
    co2: Math.round(r.CO2Emission!),
    renewablesPct,
    partial: flows.length !== flowInputs.length || r !== records[0],
    updatedAt: new Date(r.Minutes1UTC + 'Z').toISOString(),
  }
})

function sumNullable(...values: (number | null)[]): number | null {
  if (!values.every((v): v is number => Number.isFinite(v))) return null
  return values.reduce((a, b) => a + b, 0)
}
