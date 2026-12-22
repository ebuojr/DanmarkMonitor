import type { Metadata, Viewport } from 'next'
import './globals.css'
import './monitor.css'
import './glass.css'
import './statistics.css'
import './header.css'
import './news.css'
import './pages.css'
import { LocaleProvider } from '@/components/LocaleProvider'
import { MessageCard } from '@/components/MessageCard'
import { dictionaries, type Locale } from '@/lib/i18n/locale'
import { routes, SITE_URL } from '@/lib/routes'
import { pageMetadata, SITE_NAME } from '@/lib/seo'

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

// What every page shares. A missing page has nothing else, so an address, a
// canonical link or permission to index belongs in `pageMetadata` instead.
export const siteMetadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: SITE_NAME,
  authors: [{ name: 'DanmarkMonitor' }],
  creator: 'DanmarkMonitor',
}

export function homeMetadata(locale: Locale): Metadata {
  const { keywords, ...info } = dictionaries[locale].meta
  return { ...pageMetadata('home', locale, info), keywords }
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
  const home = routes.home[locale]
  return (
    <MessageCard title={title} text={text}>
      <a href={home} className="inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4">{back}</a>
    </MessageCard>
  )
}
