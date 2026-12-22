import type { MetadataRoute } from 'next'
import { absoluteUrl, routes } from '@/lib/routes'

// No dates: the texts rarely change, and the figures have their own on the page.
export default function sitemap(): MetadataRoute.Sitemap {
  return Object.values(routes).flatMap(({ da, en }) => {
    const languages = { da: absoluteUrl(da), en: absoluteUrl(en), 'x-default': absoluteUrl(da) }
    return [da, en].map(path => ({ url: absoluteUrl(path), alternates: { languages } }))
  })
}
