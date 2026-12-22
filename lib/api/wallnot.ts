import { NEWS_TOPICS, type Article, type NewsData, type NewsTopic } from '@/lib/types/news'
import { danishInstant } from '@/lib/api/copenhagen'
import { cacheFeed } from '@/lib/api/feed-cache'

const WALLNOT_URL = 'https://wallnot.dk/?category='
const DR_FEEDS = 'https://www.dr.dk/nyheder/service/feeds/'
const DR_URL = DR_FEEDS + 'indland'
const PER_TOPIC = 24
// Open publisher feeds. Only their short teasers are used.
const TEASER_FEEDS = [
  DR_URL, DR_FEEDS + 'udland', DR_FEEDS + 'kultur', DR_FEEDS + 'penge',
  'https://politiken.dk/rss/senestenyt.rss', 'https://www.berlingske.dk/content/rss', 'https://www.information.dk/feed',
]

const DANISH_MONTHS: Record<string, number> = {
  januar: 1, februar: 2, marts: 3, april: 4, maj: 5, juni: 6,
  juli: 7, august: 8, september: 9, oktober: 10, november: 11, december: 12,
}

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  aelig: 'æ', oslash: 'ø', aring: 'å', AElig: 'Æ', Oslash: 'Ø', Aring: 'Å',
}

function decode(text: string): string {
  return text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (whole, entity: string) => {
    if (!entity.startsWith('#')) return Object.hasOwn(ENTITIES, entity) ? ENTITIES[entity] : whole
    const code = /^#x/i.test(entity) ? parseInt(entity.slice(2), 16) : Number(entity.slice(1))
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole
  }).trim()
}

function articleLink(raw: string): string | null {
  try {
    const url = new URL(decode(raw))
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null
    if (!/\.[a-z]{2,}$/i.test(url.hostname) || /\.(local|localhost)$/i.test(url.hostname)) return null
    return url.href
  } catch {
    return null
  }
}

export function parseWallnot(html: string, now: number, topic: NewsTopic = 'indland'): Article[] {
  const articles = new Map<string, Article>()
  let day = ''
  let ceiling = now + 60_000
  // Each date heading owns the following stories, including across midnight.
  // Splitting first keeps broken markup from making the patterns slow.
  for (const block of html.split(/(?=<h3>|<p class="article">)/)) {
    const heading = block.startsWith('<h3>') && block.slice(4, 200).split('</h3>')[0]
    const row = block.startsWith('<p class="article">') && block.slice(19, 4000).split('</p>')[0]
    if (heading) {
      const match = heading.match(/(\d{1,2})\.\s+(\w+)\s+(\d{4})/)
      const month = match && DANISH_MONTHS[match[2].toLowerCase()]
      day = match && month ? [match[3], String(month).padStart(2, '0'), match[1].padStart(2, '0')].join('-') : ''
      continue
    }
    if (!row) continue
    const time = row.match(/^\s*(\d{2}:\d{2})/)?.[1]
    const anchor = row.match(/<span class="art">\s*<a(?:\s[^>]*)?\shref="([^"]+)"[^>]*>([^<]+)<\/a>/)
    if (!day || !time || !anchor) continue
    const link = articleLink(anchor[1])
    const title = decode(anchor[2])
    if (!link || !title || articles.has(link)) continue
    const at = danishInstant(day + 'T' + time + ':00', ceiling)
    if (!Number.isFinite(at)) continue
    ceiling = at
    const source = decode(row.match(/title="Artikel fra (.+?) - /)?.[1] ?? new URL(link).hostname)
    articles.set(link, { id: link, title, link, pubDate: new Date(at).toISOString(), source, topic })
  }
  return [...articles.values()]
}

const feedItems = (xml: string) => xml.split('<item>').slice(1, 200).map(item => item.slice(0, 12_000).split('</item>')[0])

function parseDr(xml: string): Article[] {
  const articles: Article[] = []
  for (const item of feedItems(xml)) {
    const link = articleLink(item.match(/<link>([^<]+)<\/link>/)?.[1] ?? '')
    const title = decode(item.match(/<title><!\[CDATA\[([\s\S]*?)\]\]><\/title>/)?.[1] ?? '')
    const at = Date.parse(item.match(/<pubDate>([^<]+)<\/pubDate>/)?.[1] ?? '')
    if (!link || !title || !Number.isFinite(at) || at > Date.now() + 60_000) continue
    articles.push({ id: link, title, link, pubDate: new Date(at).toISOString(), source: 'DR', topic: 'indland' })
  }
  return articles
}

/** The same article can be linked with or without www, tracking or a new slug. */
export function articleKey(link: string) {
  const url = new URL(link)
  const politiken = /^(www\.)?politiken\.dk$/.test(url.hostname) && url.pathname.match(/\/art(\d+)/)
  return politiken ? 'politiken/' + politiken[1] : url.hostname.replace(/^www\./, '') + url.pathname.replace(/\/$/, '')
}

export function parseTeasers(xml: string): [string, string][] {
  const teasers: [string, string][] = []
  for (const item of feedItems(xml)) {
    const link = articleLink((item.match(/<link>([^<]+)<\/link>/)?.[1] ?? '').trim())
    const raw = (item.split('<description>')[1] ?? '').split('</description>')[0].trim().replace(/^<!\[CDATA\[|\]\]>$/g, '').slice(0, 3000)
    // Markup arrives escaped, so decode it before removing the tags.
    const text = decode(decode(raw).replace(/<[^<>]*>/g, ' ')).replace(/\s+/g, ' ').trim()
    if (!link || text.length < 20) continue
    teasers.push([articleKey(link), text.length > 260 ? text.slice(0, Math.max(text.lastIndexOf(' ', 255), 0) || 255) + ' …' : text])
  }
  return teasers
}

async function text(url: string, timeout: number) {
  const res = await fetch(url, {
    cache: 'no-store', signal: AbortSignal.timeout(timeout), headers: { 'User-Agent': 'DanmarkMonitor/1.0' },
  })
  if (!res.ok) throw new Error('News feed failed: ' + res.status)
  const body = await res.text()
  if (body.length > 2_000_000) throw new Error('News feed is too large')
  return body
}

async function headlines(url: string, parse: (text: string, now: number) => Article[], timeout: number) {
  const articles = parse(await text(url, timeout), Date.now())
  if (!articles.length) throw new Error('No articles')
  return articles
}

function current(articles: Article[]) {
  articles.sort((a, b) => Date.parse(b.pubDate) - Date.parse(a.pubDate))
  if (!articles.length || Date.now() - Date.parse(articles[0].pubDate) > 24 * 3_600_000) throw new Error('No recent articles')
  return articles
}

const fetchTeasers = cacheFeed(600, async () => {
  const feeds = await Promise.allSettled(TEASER_FEEDS.map(async url => parseTeasers(await text(url, 4000))))
  return new Map(feeds.flatMap(feed => feed.status === 'fulfilled' ? feed.value : []))
})

async function fetchTopics() {
  const pages = await Promise.allSettled(NEWS_TOPICS.map(({ id }) =>
    headlines(WALLNOT_URL + id, (html, now) => parseWallnot(html, now, id), 9000)))
  const articles = new Map<string, Article>()
  for (const page of pages) {
    if (page.status !== 'fulfilled') continue
    for (const article of page.value.slice(0, PER_TOPIC)) if (!articles.has(article.id)) articles.set(article.id, article)
  }
  return { articles: current([...articles.values()]), provider: 'Wallnot' as const, partial: pages.some(page => page.status === 'rejected') }
}

export const fetchNews = cacheFeed(300, async (): Promise<NewsData> => {
  const teasers = fetchTeasers()
  // Limit coverage to DR's domestic RSS feed if the aggregator changes or fails.
  const { articles, provider, partial } = await fetchTopics().catch(async () =>
    ({ articles: current(await headlines(DR_URL, parseDr, 4500)), provider: 'DR' as const, partial: true }))
  const known = await teasers
  return {
    articles: articles.map(article => ({ ...article, summary: known.get(articleKey(article.link)) })),
    provider, partial, updatedAt: new Date().toISOString(),
  }
})
