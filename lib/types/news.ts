export type NewsSource = string

export const NEWS_TOPICS = [
  { id: 'indland', label: 'Danmark' },
  { id: 'udland', label: 'Udland' },
  { id: 'erhverv', label: 'Erhverv' },
  { id: 'kultur', label: 'Kultur' },
  { id: 'sport', label: 'Sport' },
  { id: 'debat', label: 'Debat' },
  { id: 'andet', label: 'Andet' },
] as const
export type NewsTopic = typeof NEWS_TOPICS[number]['id']

export interface Article {
  id: string
  title: string
  topic: NewsTopic
  /** The publisher's own teaser, when its open feed has one. */
  summary?: string
  link: string
  pubDate: string
  source: NewsSource
}

export interface NewsData {
  articles: Article[]
  provider: 'Wallnot' | 'DR'
  partial?: boolean
  updatedAt: string
}

export interface NewsResponse {
  data: NewsData | null
  error?: string
  stale?: boolean
  updatedAt: string
}
