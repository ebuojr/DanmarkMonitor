import type { MetadataRoute } from 'next'
import { absoluteUrl } from '@/lib/routes'

// The map is drawn from /api, so crawlers that run JavaScript need it as well.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/' },
    sitemap: absoluteUrl('/sitemap.xml'),
  }
}
