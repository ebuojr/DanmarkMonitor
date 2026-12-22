import { AboutPage } from '@/components/pages/AboutPage'
import { content } from '@/lib/content'
import { pageMetadata } from '@/lib/seo'

export const metadata = pageMetadata('about', 'da', content.da.pages.about)

export default function Page() {
  return <AboutPage locale="da"/>
}
