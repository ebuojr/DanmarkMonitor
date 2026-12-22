export type NewsSource = string

export const NEWS_TOPICS = ['indland', 'udland', 'erhverv', 'kultur', 'sport', 'debat', 'andet'] as const
export type NewsTopic = typeof NEWS_TOPICS[number]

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
