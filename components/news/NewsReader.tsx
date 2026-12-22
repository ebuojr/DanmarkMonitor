'use client'

import { useEffect, useRef, useState } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { ChevronRight, X } from 'lucide-react'
import { useNews } from '@/lib/hooks/useNews'
import { dayLabel, isToday, timeLabel } from '@/lib/display'
import { NEWS_TOPICS, type Article, type NewsData, type NewsTopic } from '@/lib/types/news'
import { WidgetError, WidgetSkeleton } from '@/components/ui/widget-state'
import { useDanishSource, useLocale, useText } from '@/components/LocaleProvider'
import { Linked } from '@/components/ui/linked'

type Section = 'front' | NewsTopic

/** News has its own page above the map, set for reading rather than glancing. */
export function NewsReader({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const title = useRef<HTMLHeadingElement>(null)
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="news-dim"/>
        <Dialog.Popup className="news-reader" initialFocus={title}>
          <Reader title={title}/>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function Reader({ title }: { title: React.RefObject<HTMLHeadingElement | null> }) {
  const { news: t, newsTopics, inDanish } = useText()
  const danish = useDanishSource()
  const { data, isLoading, error } = useNews()
  const [chosen, setSection] = useState<Section>('front')
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [])
  const page = useRef<HTMLDivElement>(null)
  const news = data?.data
  const topics = NEWS_TOPICS.filter(topic => news?.articles.some(a => a.topic === topic))
  // A topic can disappear while the page is open, when a source fails.
  const section = topics.some(topic => topic === chosen) ? chosen : 'front'
  const choose = (next: Section) => {
    setSection(next)
    page.current?.scrollTo({ top: 0 })
  }
  return (
    <>
      <header>
        <Dialog.Title ref={title} tabIndex={-1}>{t.title}</Dialog.Title>
        {news && <span>{t.updated(timeLabel(news.updatedAt))}{danish && ' · ' + inDanish}</span>}
        <Dialog.Close className="icon-btn" aria-label={t.close}><X size={21}/></Dialog.Close>
      </header>
      {topics.length > 1 && <nav aria-label={t.topics}>
        {['front' as const, ...topics].map(id => (
          <button key={id} aria-pressed={section === id} onClick={event => {
            choose(id)
            event.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center' })
          }}>{id === 'front' ? t.front : newsTopics[id]}</button>
        ))}
      </nav>}
      <div className="news-page" ref={page}>
        {!news ? (isLoading ? <WidgetSkeleton lines={8}/> : <WidgetError label={t.unavailable}/>)
          : section === 'front' && topics.length > 1 ? <FrontPage news={news} now={now} topics={topics} choose={choose}/>
          : <TopicPage now={now} articles={section === 'front' ? news.articles : news.articles.filter(a => a.topic === section)}/>}
        {news && <footer>
          {(error || news.partial) && <p>{t.partial}</p>}
          <p>{t.opens}{news.provider === 'DR' ? t.fromDr : <Linked text={t.fromWallnot} to={['https://wallnot.dk/']}/>}</p>
        </footer>}
      </div>
    </>
  )
}

function FrontPage({ news, now, topics, choose }: { news: NewsData; now: number; topics: readonly NewsTopic[]; choose: (id: Section) => void }) {
  const { news: t, newsTopics } = useText()
  // Lead with a recent Danish story that also has a summary to read.
  const recent = news.articles.filter(a => a.topic === 'indland').slice(0, 8)
  const lead = recent.find(a => a.summary) ?? recent[0] ?? news.articles[0]
  return (
    <>
      <Story article={lead} now={now} className="news-lead"/>
      <div className="news-topics">
        {topics.map(id => (
          <section key={id} aria-labelledby={'news-' + id}>
            <h3 id={'news-' + id}><button onClick={() => choose(id)}>{newsTopics[id]}<ChevronRight size={18}/><span className="sr-only">{t.showAll}</span></button></h3>
            {news.articles.filter(a => a.topic === id && a !== lead).slice(0, 4).map((article, i) =>
              <Story key={article.id} article={article} now={now} brief={i > 0}/>)}
          </section>
        ))}
      </div>
    </>
  )
}

function TopicPage({ now, articles }: { now: number; articles: Article[] }) {
  const locale = useLocale()
  const days: { label: string; articles: Article[] }[] = []
  for (const article of articles) {
    const label = dayLabel(article.pubDate, now, locale)
    if (days.at(-1)?.label !== label) days.push({ label, articles: [] })
    days[days.length - 1].articles.push(article)
  }
  return (
    <div className="news-list">
      {days.map(day => (
        <section key={day.label}>
          <h3>{day.label}</h3>
          {day.articles.map(article => <Story key={article.id} article={article}/>)}
        </section>
      ))}
    </div>
  )
}

/** `now` adds the day to stories that are not from today. */
function Story({ article, now, brief, className }: { article: Article; now?: number; brief?: boolean; className?: string }) {
  const locale = useLocale()
  const danish = useDanishSource()
  const day = now && !isToday(article.pubDate, now) && dayLabel(article.pubDate, now, locale)
  return (
    <article className={className}>
      <a href={article.link} target="_blank" rel="noopener noreferrer">
        <h4 lang={danish}>{article.title}</h4>
        {!brief && article.summary && <p lang={danish}>{article.summary}</p>}
        <small><b>{article.source}</b> <time dateTime={article.pubDate}>{day && day + ' '}{timeLabel(article.pubDate)}</time></small>
      </a>
    </article>
  )
}
