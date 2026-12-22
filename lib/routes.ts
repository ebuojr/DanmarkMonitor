import type { Locale } from '@/lib/i18n/locale'

export const SITE_URL = 'https://danmark-monitor.vercel.app'

// Every page and its address in both languages. Canonicals, language links,
// the sitemap and the links between pages all read this table.
export const routes = {
  home: { da: '/', en: '/en' },
  prices: { da: '/elpriser-i-dag', en: '/en/electricity-prices-today' },
  municipalities: { da: '/kommuner', en: '/en/municipalities' },
  transport: { da: '/tog-og-busser', en: '/en/trains-and-buses' },
  ships: { da: '/skibstrafik', en: '/en/ship-traffic' },
  about: { da: '/om', en: '/en/about' },
} as const satisfies Record<string, Record<Locale, string>>

export type Topic = keyof typeof routes
export type Subpage = Exclude<Topic, 'home'>
export const subpages = (Object.keys(routes) as Topic[]).filter((topic): topic is Subpage => topic !== 'home')

/** The full address, written exactly like the canonical link: no slash after the domain. */
export const absoluteUrl = (path: string) => SITE_URL + (path === '/' ? '' : path)

// What a link can open on the map, as in `/en#ships`. A hash keeps the front
// page a single, prerendered address.
const mapViews = ['weather', 'transport', 'roadtraffic', 'flights', 'ships', 'energy', 'statistics'] as const
export type MapView = typeof mapViews[number]

export const mapView = (hash: string) => mapViews.find(view => '#' + view === hash)
export const mapLink = (locale: Locale, view?: MapView) => routes.home[locale] + (view ? '#' + view : '')
