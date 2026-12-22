import { content } from '@/lib/content'
import type { Locale } from '@/lib/i18n/locale'
import { ContentPage, Sections } from './ContentPage'
import { RichText } from './RichText'

export function AboutPage({ locale }: { locale: Locale }) {
  const t = content[locale].about
  return (
    <ContentPage topic="about" locale={locale} after={<>
      <section>
        <h2>{t.sources}</h2>
        <table className="doc-table doc-sources">
          <thead><tr><th scope="col">{t.topic}</th><th scope="col">{t.source}</th></tr></thead>
          <tbody>{t.list.map(([topic, source]) => <tr key={topic}><th scope="row">{topic}</th><td><RichText text={source}/></td></tr>)}</tbody>
        </table>
      </section>
      <Sections sections={t.after}/>
    </>}/>
  )
}
