import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { NextResponse } from 'next/server'

// One recorded hour from the Danish Maritime Authority, made by `npm run ships`.
export async function GET(request: Request) {
  const value = new URL(request.url).searchParams.get('hour') ?? ''
  if (!/^\d{1,2}$/.test(value) || Number(value) > 23) {
    return NextResponse.json({ error: 'Invalid hour' }, { status: 400 })
  }
  try {
    const file = path.join(process.cwd(), 'data', 'ships', value.padStart(2, '0') + '.json')
    return new NextResponse(await readFile(file), {
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=600' },
    })
  } catch {
    return NextResponse.json({ error: 'No ship replay. Run `npm run ships`.' }, { status: 503 })
  }
}
