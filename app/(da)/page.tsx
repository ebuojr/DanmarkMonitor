import { CommandCenter } from '@/components/dashboard/CommandCenter'
import { homeMetadata } from '../document'

export const metadata = homeMetadata('da')

export default function Home() {
  return <CommandCenter />
}
