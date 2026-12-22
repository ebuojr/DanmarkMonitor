import type { Locale } from '@/lib/i18n/locale'
import { da, type Content } from './da'
import { en } from './en'

/** Only for server components, see `da.ts`. */
export const content: Record<Locale, Content> = { da, en }
