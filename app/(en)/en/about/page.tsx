import { AboutPage } from '@/components/pages/AboutPage'
import { content } from '@/lib/content'
import { pageMetadata } from '@/lib/seo'

export const metadata = pageMetadata('about', 'en', content.en.pages.about)

export default function Page() {
  return <AboutPage locale="en"/>
}
