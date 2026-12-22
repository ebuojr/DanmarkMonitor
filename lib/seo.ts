import type { Metadata } from 'next'
import type { Locale } from '@/lib/i18n/locale'
import { absoluteUrl, routes, SITE_URL, type Topic } from '@/lib/routes'

export const SITE_NAME = 'Danmark Monitor'
export const GITHUB_URL = 'https://github.com/ebuojr/DanmarkMonitor'

const OPEN_GRAPH_LOCALE: Record<Locale, string> = { da: 'da_DK', en: 'en_GB' }
const SHARE_IMAGE_ALT: Record<Locale, string> = {
  da: 'Danmark Monitor: live kort over Danmark, her med indbyggertal i kommunerne som et 3D-kort',
  en: 'Danmark Monitor: live map of Denmark, here with population by municipality as a 3D map',
}

interface PageInfo { title: string; description: string }

/** A page names the site last, unless the title already does. */
const fullTitle = (title: string) => title.includes(SITE_NAME) ? title : `${title} | ${SITE_NAME}`

/**
 * Everything that describes one page to search engines and link previews. Next
 * merges only the outermost keys, so a page has to state the complete
 * `openGraph` and `twitter` objects. Never use it for a page that is missing.
 */
export function pageMetadata(topic: Topic, locale: Locale, { title: name, description }: PageInfo): Metadata {
  const title = fullTitle(name)
  const path = routes[topic][locale]
  const image = { url: `/share-${locale}.jpg`, width: 1200, height: 630, type: 'image/jpeg', alt: SHARE_IMAGE_ALT[locale] }
  return {
    title: { absolute: title },
    description,
    robots: { index: true, follow: true },
    alternates: {
      canonical: path,
      languages: { ...routes[topic], 'x-default': routes[topic].da },
    },
    openGraph: {
      type: 'website',
      locale: OPEN_GRAPH_LOCALE[locale],
      alternateLocale: OPEN_GRAPH_LOCALE[locale === 'da' ? 'en' : 'da'],
      url: path,
      title,
      description,
      siteName: SITE_NAME,
      images: [image],
    },
    twitter: { card: 'summary_large_image', title, description, images: [{ url: image.url, alt: image.alt }] },
  }
}

type Thing = Record<string, unknown>

const graph = (...things: Thing[]): Thing => ({ '@context': 'https://schema.org', '@graph': things })
const website: Thing = {
  '@type': 'WebSite',
  '@id': SITE_URL + '/#website',
  name: SITE_NAME,
  alternateName: 'DanmarkMonitor',
  url: SITE_URL,
  inLanguage: ['da', 'en'],
  sameAs: GITHUB_URL,
}

export function homeData(locale: Locale, description: string) {
  return graph(website, {
    '@type': 'WebApplication',
    '@id': absoluteUrl(routes.home[locale]) + '#app',
    name: SITE_NAME,
    alternateName: 'DanmarkMonitor',
    url: absoluteUrl(routes.home[locale]),
    description,
    inLanguage: locale,
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'Any',
    browserRequirements: 'Requires JavaScript and WebGL',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: 0, priceCurrency: 'DKK' },
    image: absoluteUrl(`/share-${locale}.jpg`),
    sameAs: GITHUB_URL,
    isPartOf: { '@id': website['@id'] },
  })
}

/** `about` is the thing the page presents, such as a dataset. */
export function pageData(topic: Topic, locale: Locale, { title, description }: PageInfo, about?: Thing) {
  const url = absoluteUrl(routes[topic][locale])
  return graph(website, {
    '@type': topic === 'about' ? 'AboutPage' : 'WebPage',
    '@id': url,
    url,
    name: title,
    description,
    inLanguage: locale,
    isPartOf: { '@id': website['@id'] },
    breadcrumb: { '@id': url + '#breadcrumb' },
    ...about && { mainEntity: { '@id': url + '#' + String(about['@type']).toLowerCase() } },
  }, {
    '@type': 'BreadcrumbList',
    '@id': url + '#breadcrumb',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: SITE_NAME, item: absoluteUrl(routes.home[locale]) },
      { '@type': 'ListItem', position: 2, name: title, item: url },
    ],
  }, ...about ? [{ '@id': url + '#' + String(about['@type']).toLowerCase(), url, ...about }] : [])
}

/** JSON for a script element. An escaped `<` can never close the element. */
export const jsonLd = (data: Thing) => JSON.stringify(data).replace(/</g, '\\u003c')
