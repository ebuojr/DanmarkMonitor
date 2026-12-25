import type { MetadataRoute } from 'next'
import { SITE_NAME } from '@/lib/seo'

// Opened from the Home Screen the site fills the screen, without the browser's
// bars. There is no `start_url`, so each language opens on its own address.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: SITE_NAME,
    short_name: SITE_NAME,
    scope: '/',
    display: 'standalone',
    background_color: '#0a0b0f',
    theme_color: '#0a0b0f',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  }
}
