'use client'

import { createContext, useContext, type ReactNode } from 'react'
import { dictionaries, type Dictionary, type Locale } from '@/lib/i18n/locale'

const LocaleContext = createContext<Locale>('da')

/** The server only passes the language. The texts contain functions, which cannot cross that boundary. */
export function LocaleProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  return <LocaleContext value={locale}>{children}</LocaleContext>
}

export const useLocale = () => useContext(LocaleContext)

/** The dictionary never changes within a page, so it is safe in effects. */
export const useText = (): Dictionary => dictionaries[useLocale()]

/** `lang` for source text that only exists in Danish. Nothing on the Danish page. */
export const useDanishSource = () => useLocale() === 'da' ? undefined : 'da'
