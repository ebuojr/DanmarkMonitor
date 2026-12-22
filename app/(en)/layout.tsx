import { RootDocument, siteMetadata, siteViewport } from '../document'

export const viewport = siteViewport
export const metadata = siteMetadata('en')

export default function EnglishLayout({ children }: { children: React.ReactNode }) {
  return <RootDocument locale="en">{children}</RootDocument>
}
