export interface Stock {
  symbol: string
  name: string
  price: number
  change: number
  changePercent: number
  currency: string
  asOf: string
}

export interface StocksResponse {
  stocks: Stock[]
  partial: boolean
  updatedAt: string
}
