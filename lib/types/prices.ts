export interface PricePoint {
  /** Local delivery time in Denmark. startUTC disambiguates the autumn hour. */
  hourDK: string
  startUTC?: string
  /** Spot in øre/kWh, excluding VAT, tariffs and fees. */
  dk1: number | null
  dk2: number | null
}

export interface PriceData {
  current: PricePoint | null
  series?: PricePoint[]
  intervalMinutes?: number
  partial?: boolean
  updatedAt: string
  isStale: boolean
}

export interface PriceResponse {
  data: PriceData | null
  error?: string
  updatedAt: string
}
