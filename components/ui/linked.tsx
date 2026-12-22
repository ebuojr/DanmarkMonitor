/** Text from a dictionary where each [label] becomes the next link in `to`. */
export function Linked({ text, to, className }: { text: string; to: string[]; className?: string }) {
  return text.split(/\[([^\]]+)\]/).map((part, i) => i % 2
    ? <a key={i} className={className} href={to[(i - 1) / 2]} target="_blank" rel="noopener noreferrer">{part}</a>
    : part)
}
