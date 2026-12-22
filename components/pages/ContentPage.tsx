import type { ReactNode } from 'react'
import { ArrowRight, ChevronRight } from 'lucide-react'
import { Logo } from '@/components/dashboard/Logo'
import { LanguageLink } from '@/components/LanguageLink'
import { content } from '@/lib/content'
import type { Section } from '@/lib/content/da'
import { dictionaries, type Locale } from '@/lib/i18n/locale'
import { mapLink, routes, subpages, type MapView, type Subpage } from '@/lib/routes'
import { GITHUB_URL, pageData, SITE_NAME } from '@/lib/seo'
import { JsonLd } from './JsonLd'
import { RichText } from './RichText'

const views: Record<Subpage, MapView | undefined> = {
  prices: 'energy', municipalities: 'statistics', transport: 'transport', ships: 'ships', about: undefined,
}

interface Props {
  topic: Subpage
  locale: Locale
  /** Replaces the fixed introduction on pages whose first lines hold figures. */
  lead?: string[]
  /** Schema.org description of what the page presents. */
  about?: Record<string, unknown>
  /** Tables, shown before the text. */
  children?: ReactNode
  /** Sections after the page's own. */
  after?: ReactNode
}

/**
 * A readable page beside the map, complete in the server's HTML. Links are plain
 * anchors: opening the map is a full load, which also restores its own colours.
 */
export function ContentPage({ topic, locale, lead, about, children, after }: Props) {
  const t = content[locale]
  const page = t.pages[topic]
  const { links } = dictionaries[locale]
  return (
    <div className="doc">
      <JsonLd data={pageData(topic, locale, { title: page.heading, description: page.description }, about)}/>
      <header className="doc-head">
        <a className="doc-brand" href={routes.home[locale]}><Logo/><span>{SITE_NAME}</span></a>
        <LanguageLink variant="menu" topic={topic} className="doc-language"/>
      </header>
      <main className="doc-main">
        <h1>{page.heading}</h1>
        <div className="doc-lead">{(lead ?? page.lead).map(text => <p key={text}><RichText text={text}/></p>)}</div>
        <a className="doc-open" href={mapLink(locale, views[topic])}>{page.open}<ArrowRight size={18}/></a>
        {children}
        <Sections sections={page.sections}/>
        {after}
      </main>
      <footer className="doc-foot">
        <nav aria-label={t.related}>
          <h2>{t.related}</h2>
          <ul>
            {subpages.filter(other => other !== topic).map(other => <li key={other}>
              <a href={routes[other][locale]}>{links[other]}<ChevronRight size={17}/></a>
            </li>)}
          </ul>
        </nav>
        <a className="doc-code" href={GITHUB_URL} target="_blank" rel="noopener noreferrer">{t.code}</a>
      </footer>
    </div>
  )
}

export function Sections({ sections }: { sections: Section[] }) {
  return sections.map(({ heading, text, list }) => (
    <section key={heading}>
      <h2>{heading}</h2>
      {text?.map(paragraph => <p key={paragraph}><RichText text={paragraph}/></p>)}
      {list && <ul>{list.map(item => <li key={item}><RichText text={item}/></li>)}</ul>}
    </section>
  ))
}
