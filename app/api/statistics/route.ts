import { fetchStatistics } from '@/lib/api/statbank'
import { TABLES } from '@/lib/types/statistics'

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get('table') ?? 'FOLK1AM'
  const table = TABLES.find(t => t === id)
  if (!table) return Response.json({ error: 'Ukendt statistik' }, { status: 400 })
  try {
    const data = await fetchStatistics(table)
    return Response.json(data, { headers: { 'Cache-Control': 'public, max-age=300, s-maxage=1800' } })
  } catch (error) {
    console.error('[api/statistics]', table, error)
    return Response.json({ error: 'Statistikbanken kunne ikke hentes' }, { status: 502 })
  }
}
