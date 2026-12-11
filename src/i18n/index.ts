import { Fragment, createElement, useMemo, type ReactNode } from 'react'
import { useSettings } from '@/store/settings'
import { PROVIDERS } from '@/lib/providers'
import { en } from './en'
import { ptBR } from './pt-BR'

import type { Locale } from '@/store/settings'

export type { Locale }
export const LOCALES: Locale[] = ['en', 'pt-BR']

const DICTS: Record<Locale, Record<string, string>> = { en, 'pt-BR': ptBR }

type RawKey = keyof typeof en
type Base<K> = K extends `${infer B}_${'one' | 'other'}` ? B : K
export type TKey = Base<RawKey>
export type Vars = Record<string, string | number>

export function isLocale(x: unknown): x is Locale {
  return x === 'en' || x === 'pt-BR'
}

function lookup(locale: Locale, key: string, vars?: Vars): string {
  const dict = DICTS[locale]
  let k = key
  if (vars && typeof vars.count === 'number' && `${key}_other` in dict) k = `${key}_${vars.count === 1 ? 'one' : 'other'}`
  return dict[k] ?? en[k as RawKey] ?? key
}

function fill(text: string, vars: Vars | undefined, locale: Locale): string {
  if (!vars) return text
  return text.replace(/\{(\w+)\}/g, (m, name: string) => {
    const v = vars[name]
    if (v === undefined) return m
    return typeof v === 'number' ? v.toLocaleString(locale) : v
  })
}

export interface Translator {
  (key: TKey, vars?: Vars): string
  locale: Locale
  /** Interpolates React nodes (bold names, styled amounts) into a string. */
  rich: (key: TKey, vars: Record<string, ReactNode>) => ReactNode
  /** Translates a message that may be a key from the core ("code" or "code|arg"), else returns it as-is. */
  msg: (raw: string, vars?: Vars) => string
  has: (key: string) => boolean
}

function makeT(locale: Locale): Translator {
  const t = ((key: TKey, vars?: Vars) => fill(lookup(locale, key, vars), vars, locale)) as Translator
  t.locale = locale
  t.has = (key) => key in DICTS[locale] || `${key}_other` in DICTS[locale]
  t.rich = (key, vars) => {
    const count = typeof vars.count === 'number' ? vars.count : undefined
    const text = lookup(locale, key, count === undefined ? undefined : { count })
    const parts = text.split(/(\{\w+\})/g)
    return createElement(
      Fragment,
      null,
      ...parts.map((p, i) => {
        const name = /^\{(\w+)\}$/.exec(p)?.[1]
        if (!name || !(name in vars)) return p
        const v = vars[name]
        return createElement(Fragment, { key: i }, typeof v === 'number' ? v.toLocaleString(locale) : v)
      }),
    )
  }
  t.msg = (raw, vars) => {
    const text = raw.replace(/^Error:\s*/, '')
    const [code, arg] = text.split('|')
    if (!t.has(code)) return text
    const name = arg ? (PROVIDERS.find((p) => p.id === arg)?.name ?? arg) : undefined
    return t(code as TKey, { ...vars, ...(name ? { arg: name } : {}) })
  }
  return t
}

const cache = new Map<Locale, Translator>()
export function translator(locale: Locale): Translator {
  let t = cache.get(locale)
  if (!t) cache.set(locale, (t = makeT(locale)))
  return t
}

/** For code outside React: formatters, stores, the assistant's prompts. */
export const getT = () => translator(useSettings.getState().locale)

export function useT(): Translator {
  const locale = useSettings((s) => s.locale)
  return useMemo(() => translator(locale), [locale])
}

export const intlLocale = (l: Locale) => (l === 'pt-BR' ? 'pt-BR' : 'en-US')
