import type { ReactNode } from 'react'

const outside = (href: string) => !href.startsWith('/')

function links(text: string): ReactNode[] {
  // Every match adds two parts, a label and an address, between plain text.
  const parts = text.split(/\[([^\]]+)\]\(([^)\s]+)\)/)
  return parts.map((part, i) => i % 3 === 0 ? part : i % 3 === 1
    ? <a key={i} href={parts[i + 1]} {...outside(parts[i + 1]) && { target: '_blank', rel: 'noopener noreferrer' }}>{part}</a>
    : null)
}

/** Our own page texts, with `[label](address)` as a link and `**words**` in bold. */
export function RichText({ text }: { text: string }) {
  return text.split(/\*\*(.+?)\*\*/).map((part, i) => i % 2 ? <b key={i}>{links(part)}</b> : <span key={i}>{links(part)}</span>)
}
