import { CommandCenter } from '@/components/dashboard/CommandCenter'
import { JsonLd } from '@/components/pages/JsonLd'
import { dictionaries } from '@/lib/i18n/locale'
import { homeData } from '@/lib/seo'
import { homeMetadata } from '../document'

export const metadata = homeMetadata('da')

export default function Home() {
  return (
    <>
      <JsonLd data={homeData('da', dictionaries.da.meta.description)}/>
      <CommandCenter />
    </>
  )
}
