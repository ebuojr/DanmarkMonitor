import { NextResponse } from 'next/server'
import { fetchCphBoard } from '@/lib/api/cph'
import { fetchBllBoard } from '@/lib/api/bll'
import { fetchAalBoard } from '@/lib/api/aal'
import { fetchAarBoard } from '@/lib/api/aar'
import { fetchEbjBoard } from '@/lib/api/ebj'
import { fetchSgdBoard } from '@/lib/api/sgd'
import type { AirportCode, BoardFlight } from '@/lib/types/flights'

const FETCHERS: Record<AirportCode, (direction: 'A' | 'D') => Promise<BoardFlight[]>> = {
  CPH: fetchCphBoard,
  BLL: fetchBllBoard,
  AAL: fetchAalBoard,
  AAR: fetchAarBoard,
  EBJ: fetchEbjBoard,
  SGD: fetchSgdBoard,
}

export async function GET(request: Request) {
  const updatedAt = new Date().toISOString()
  const { searchParams } = new URL(request.url)
  const directionParam = searchParams.get('direction') ?? 'A'
  const codeParam = searchParams.get('code') ?? 'CPH'

  if (directionParam !== 'A' && directionParam !== 'D') {
    return NextResponse.json(
      { data: null, error: "direction must be 'A' or 'D'", updatedAt },
      { status: 400 }
    )
  }
  const direction = directionParam

  if (!Object.hasOwn(FETCHERS, codeParam)) {
    return NextResponse.json(
      { data: null, error: 'code must be one of ' + Object.keys(FETCHERS).join(', '), updatedAt },
      { status: 400 }
    )
  }
  const code = codeParam as AirportCode

  try {
    const flights = await FETCHERS[code](direction)
    return NextResponse.json({ data: { flights, direction, airport: code, updatedAt }, updatedAt })
  } catch (error) {
    console.error('[api/airport]', error)
    return NextResponse.json(
      { data: null, error: 'Upstream fetch failed', updatedAt },
      { status: 502 }
    )
  }
}
