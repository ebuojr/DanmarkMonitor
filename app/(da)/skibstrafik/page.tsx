import { ContentPage } from '@/components/pages/ContentPage'
import { content } from '@/lib/content'
import { pageMetadata } from '@/lib/seo'

export const metadata = pageMetadata('ships', 'da', content.da.pages.ships)

export default function Page() {
  return <ContentPage topic="ships" locale="da"/>
}
