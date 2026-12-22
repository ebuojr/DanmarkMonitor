'use client'

import { ChevronRight, Languages } from 'lucide-react'
import { homePath, type Locale } from '@/lib/i18n/locale'
import { useLocale } from './LocaleProvider'

// Each language is named in itself, whichever page the link is on.
const NAMES: Record<Locale, { code: string; name: string }> = {
  da: { code: 'DA', name: 'Dansk' },
  en: { code: 'EN', name: 'English' },
}

/**
 * Opens the same monitor in the other language. Layers, town and map style are
 * kept in the browser. `bar` is for the top bar, `row` for the phone overview.
 */
export function LanguageLink({ variant, className }: { variant: 'bar' | 'menu' | 'row'; className: string }) {
  const other = useLocale() === 'da' ? 'en' : 'da'
  const { name, code } = NAMES[other]
  // The languages have separate root layouts, so this is a full page load.
  return (
    <a className={className} href={homePath[other]} hrefLang={other} lang={other}
      {...variant === 'bar' && { 'aria-label': name, title: name }}>
      {variant === 'bar' ? <span>{code}</span> : variant === 'menu' ? <><Languages size={16}/>{name}</>
        : <><Languages size={18}/><b>{name}</b><ChevronRight size={16}/></>}
    </a>
  )
}
