import type { Metadata, Viewport } from 'next'
import './globals.css'
import './monitor.css'
import './glass.css'
import './statistics.css'
import './header.css'
import './news.css'
import { LocaleProvider } from '@/components/LocaleProvider'
import { MessageCard } from '@/components/MessageCard'
import { dictionaries, homePath, type Locale } from '@/lib/i18n/locale'

// Shared by the two root layouts, `(da)` and `(en)`. Each language has its own
// so that both pages are prerendered with the right `<html lang>`.

export const siteViewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // Let iOS account for the host browser's bars and sensor housing once.
  viewportFit: 'contain',
  interactiveWidget: 'resizes-content',
  themeColor: '#000000',
}

const OPEN_GRAPH_LOCALE: Record<Locale, string> = { da: 'da_DK', en: 'en_GB' }

export function siteMetadata(locale: Locale): Metadata {
  const { description, share, keywords } = dictionaries[locale].meta
  const other = locale === 'da' ? 'en' : 'da'
  return {
    metadataBase: new URL('https://danmark-monitor.vercel.app'),
    title: {
      default: 'Danmark Monitor',
      template: '%s — Danmark Monitor',
    },
    description,
    keywords,
    authors: [{ name: 'DanmarkMonitor' }],
    creator: 'DanmarkMonitor',
    openGraph: {
      type: 'website',
      locale: OPEN_GRAPH_LOCALE[locale],
      alternateLocale: OPEN_GRAPH_LOCALE[other],
      url: homePath[locale],
      title: 'Danmark Monitor',
      description: share,
      siteName: 'Danmark Monitor',
    },
    twitter: {
      card: 'summary',
      title: 'Danmark Monitor',
      description: share,
    },
  }
}

// Only for the home pages, so that a 404 page is neither indexed nor canonical.
export function homeMetadata(locale: Locale): Metadata {
  return {
    robots: { index: true, follow: true },
    alternates: {
      canonical: homePath[locale],
      languages: { ...homePath, 'x-default': homePath.da },
    },
  }
}

export function RootDocument({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return (
    <html lang={locale} className="dark">
      <body className="overflow-hidden antialiased">
        <LocaleProvider locale={locale}>{children}</LocaleProvider>
      </body>
    </html>
  )
}

export function NotFound({ locale }: { locale: Locale }) {
  const { title, text, back } = dictionaries[locale].notFound
  const home = homePath[locale]
  return (
    <MessageCard title={title} text={text}>
      <a href={home} className="inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4">{back}</a>
    </MessageCard>
  )
}
