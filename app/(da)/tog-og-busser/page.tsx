import { ContentPage } from '@/components/pages/ContentPage'
import { content } from '@/lib/content'
import { pageMetadata } from '@/lib/seo'

export const metadata = pageMetadata('transport', 'da', content.da.pages.transport)

export default function Page() {
  return <ContentPage topic="transport" locale="da"/>
}
