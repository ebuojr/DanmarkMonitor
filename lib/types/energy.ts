export interface EnergyProduction {
  wind: number
  solar: number
  /** Legacy aliases for generation by plant capacity, not fuel source. */
  bio: number
  thermal: number
  smallPlants?: number
  largePlants?: number
  /** @deprecated Hydro is not reported separately by this source. */
  hydro: number
  hydroAvailable?: boolean
  total: number
}

export interface EnergyExchangeFlow {
  label: string
  mw: number
}

export interface EnergyExchange {
  sum: number
  flows: EnergyExchangeFlow[]
}

export interface EnergyData {
  production: EnergyProduction
  partial?: boolean
  windOffshore: number
  windOnshore: number
  exchange: EnergyExchange
  co2: number
  /** Wind and solar share of domestic generation. */
  renewablesPct: number
  updatedAt: string
}

export interface EnergyResponse {
  data: EnergyData | null
  error?: string
  stale?: boolean
  updatedAt: string
}
