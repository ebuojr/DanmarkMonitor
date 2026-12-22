import { unstable_cache } from 'next/cache'
import { connection } from 'next/server'
import { fetchStatistics } from '@/lib/api/statbank'
import { content } from '@/lib/content'
import { formatNumber, longDateLabel } from '@/lib/display'
import { dictionaries, type Locale } from '@/lib/i18n/locale'
import { COLUMNS, columnTable, latestFigures, municipalityRows, type Column, type Figures } from '@/lib/municipality-table'
import { SITE_NAME } from '@/lib/seo'
import { metrics, periodLabel } from '@/lib/statistics'
import { ContentPage } from './ContentPage'
import { RichText } from './RichText'

const PATIENCE = 8000

// Kept for an hour across server instances, and an old copy outlives a source
// that is down. An error is never kept, so the next visitor gets a new attempt.
const cachedFigures = unstable_cache(
  async (column: Column) => latestFigures(await fetchStatistics(columnTable(column)), column),
  ['municipality-table'], { revalidate: 3600 },
)

async function figuresFor(column: Column) {
  let timer: NodeJS.Timeout | undefined
  try {
    return await Promise.race([
      cachedFigures(column),
      // The page is worth more in time without a column than late with it.
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Timeout')), PATIENCE) }),
    ])
  } catch (error) {
    console.error('[municipalities page]', column, error)
    return null
  } finally {
    clearTimeout(timer)
  }
}

/** All 98 municipalities. Rendered on request, since the build must not depend on the source. */
export async function MunicipalitiesPage({ locale }: { locale: Locale }) {
  await connection()
  const loaded = await Promise.all(COLUMNS.map(figuresFor))
  const figures = Object.fromEntries(COLUMNS.map((column, i) => [column, loaded[i]])) as Figures
  return <MunicipalitiesContent figures={figures} locale={locale}/>
}

export function MunicipalitiesContent({ figures, locale }: { figures: Figures; locale: Locale }) {
  const { municipalities: t, pages } = content[locale]
  const { metrics: names, statistics } = dictionaries[locale]
  const { country, rows } = municipalityRows(figures, locale)
  const { population } = figures
  const count = (value: number | null) => formatNumber(value, 0, locale)
  const known = population ? rows.filter(row => row.values[0] != null) : []
  // Without every municipality, the largest and smallest are not known.
  const complete = known.length === rows.length
  const largest = known[0], smallest = known.at(-1)
  const missing = COLUMNS.some(column => !figures[column])
  const loaded = COLUMNS.flatMap(column => figures[column] ? [{ column, ...figures[column] }] : [])
  const lead = [
    population && complete && largest && smallest
      ? t.lead(rows.length, largest.name, count(largest.values[0]), smallest.name, count(smallest.values[0]),
        periodLabel('population', population.period, false, locale)) + ' ' + t.sorted
      : known.length ? t.partialLead(rows.length) : t.unavailableLead(rows.length),
    ...missing || !complete ? [t.unavailable] : [],
  ]
  // The figures are those of Statistics Denmark. Only the selection is ours.
  const dataset = missing || !complete ? undefined : {
    '@type': 'Dataset',
    name: pages.municipalities.title,
    description: pages.municipalities.description,
    inLanguage: locale,
    creator: { '@type': 'Organization', name: statistics.agency, url: 'https://www.dst.dk/' },
    publisher: { '@type': 'Organization', name: SITE_NAME },
    license: 'https://creativecommons.org/licenses/by/4.0/',
    isAccessibleForFree: true,
    isBasedOn: [...new Set(COLUMNS.map(column => statistics.tableUrl + columnTable(column)))],
    dateModified: loaded.map(figure => figure.updatedAt).sort().at(-1),
    spatialCoverage: { '@type': 'Country', name: statistics.denmark },
    variableMeasured: loaded.map(({ column, period }) => `${names[column].label} (${periodLabel(column, period, false, locale)})`),
  }
  const cells = (values: (number | null)[]) => COLUMNS.map((column, i) => (
    <td key={column}>{column === 'growth' && (values[i] ?? 0) > 0 && '+'}{formatNumber(values[i], metrics[column].decimals, locale)}</td>
  ))
  return (
    <ContentPage topic="municipalities" locale={locale} lead={lead} about={dataset}
      after={loaded.length > 0 && <section>
        <h2>{t.meaning}</h2>
        <dl>
          {loaded.map(({ column, updatedAt }) => <div key={column}>
            <dt>{names[column].label}</dt>
            <dd>{names[column].explanation} <RichText text={`[${t.table(columnTable(column))}](${statistics.tableUrl + columnTable(column)}), ${t.published(longDateLabel(updatedAt, locale))}.`}/></dd>
          </div>)}
        </dl>
      </section>}>
      <table className="doc-table doc-rows doc-areas">
        <caption>{t.caption}</caption>
        <thead><tr>
          <th scope="col">{t.name}</th>
          {COLUMNS.map(column => <th key={column} scope="col">{t.columns[column]}
            <small>{[t.units[column], figures[column] && periodLabel(column, figures[column].period, false, locale)].filter(Boolean).join(' · ')}</small></th>)}
        </tr></thead>
        <tbody>
          {population && <tr className="doc-total"><th scope="row">{t.country}</th>{cells(country.values)}</tr>}
          {rows.map(({ code, name, values }) => <tr key={code}><th scope="row">{name}</th>{cells(values)}</tr>)}
        </tbody>
      </table>
    </ContentPage>
  )
}
