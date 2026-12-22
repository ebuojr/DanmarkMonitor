import { da, type Dictionary } from '@/lib/i18n/da'
import { en } from '@/lib/i18n/en'

export type { Dictionary }
export type Locale = 'da' | 'en'

/** Every language is included, since the search accepts terms in both. */
export const dictionaries: Record<Locale, Dictionary> = { da, en }

/** The front page of each language. */
export const homePath: Record<Locale, string> = { da: '/', en: '/en' }
