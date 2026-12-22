import { MunicipalitiesPage } from '@/components/pages/MunicipalitiesPage'
import { content } from '@/lib/content'
import { pageMetadata } from '@/lib/seo'

export const metadata = pageMetadata('municipalities', 'da', content.da.pages.municipalities)

export default function Page() {
  return <MunicipalitiesPage locale="da"/>
}
