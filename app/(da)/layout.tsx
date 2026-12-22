import { RootDocument, siteMetadata, siteViewport } from '../document'

export const viewport = siteViewport
export const metadata = siteMetadata

export default function DanishLayout({ children }: { children: React.ReactNode }) {
  return <RootDocument locale="da">{children}</RootDocument>
}
