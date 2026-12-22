'use client'

import { useNews } from '@/lib/hooks/useNews'
import { timeLabel } from '@/lib/display'
import { WidgetError, WidgetSkeleton } from '@/components/ui/widget-state'
import { useDanishSource, useText } from '@/components/LocaleProvider'

/** The newest Danish headlines for the overview. NewsReader has the rest. */
export function NewsWidget({ limit }: { limit: number }) {
  const t = useText().news
  const lang = useDanishSource()
  const { data, isLoading, error } = useNews()
  if (isLoading) return <WidgetSkeleton lines={3} />
  if (error || !data?.data) return <WidgetError label={t.unavailable} />
  const danish = data.data.articles.filter(a => a.topic === 'indland')
  return (
    <div className="news-feed">
      {(danish.length ? danish : data.data.articles).slice(0, limit).map(a => (
        <a key={a.id} href={a.link} target="_blank" rel="noopener noreferrer">
          <span className="line-clamp-3" lang={lang}>{a.title}</span>
          <span className="news-meta">{a.source}<time dateTime={a.pubDate}>{timeLabel(a.pubDate)}</time></span>
        </a>
      ))}
    </div>
  )
}
