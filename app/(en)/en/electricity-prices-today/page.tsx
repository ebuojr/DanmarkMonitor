import { PricesPage } from '@/components/pages/PricesPage'
import { content } from '@/lib/content'
import { pageMetadata } from '@/lib/seo'

export const metadata = pageMetadata('prices', 'en', content.en.pages.prices)

export default function Page() {
  return <PricesPage locale="en"/>
}
