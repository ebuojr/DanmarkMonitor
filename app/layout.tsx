import type { Metadata, Viewport } from 'next'
import './globals.css'
import './monitor.css'
import './glass.css'
import './statistics.css'
import './header.css'
import './news.css'

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // Let iOS account for the host browser's bars and sensor housing once.
  viewportFit: 'contain',
  interactiveWidget: 'resizes-content',
  themeColor: '#000000',
}

export const metadata: Metadata = {
  title: {
    default: 'Danmark Monitor',
    template: '%s — Danmark Monitor',
  },
  description:
    'Følg Danmark på et interaktivt kort med vejr, elpriser, energiproduktion, tog, busser, vejtrafik, fly, nyheder og nøgletal for alle 98 kommuner.',
  keywords: [
    'Danmark', 'live kort', 'vejr', 'DMI', 'energi', 'elspot', 'transport', 'S-tog',
    'kommuner', 'statistik', 'befolkning', 'metro', 'bus', 'vejtrafik', 'nyheder', 'fly', 'realtid', 'dashboard',
  ],
  authors: [{ name: 'DanmarkMonitor' }],
  creator: 'DanmarkMonitor',
  robots: { index: true, follow: true },
  openGraph: {
    type: 'website',
    locale: 'da_DK',
    title: 'Danmark Monitor',
    description: 'Realtids situationsoverblik over Danmark — vejr, energi, transport og nyheder.',
    siteName: 'Danmark Monitor',
  },
  twitter: {
    card: 'summary',
    title: 'Danmark Monitor',
    description: 'Realtids situationsoverblik over Danmark — vejr, energi, transport og nyheder.',
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="da" className="dark">
      <body className="overflow-hidden antialiased">{children}</body>
    </html>
  )
}
