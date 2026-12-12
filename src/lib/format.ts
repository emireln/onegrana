import { useSettings } from '@/store/settings'
import { getT, intlLocale } from '@/i18n'

const loc = () => intlLocale(useSettings.getState().locale)

const moneyCache = new Map<string, Intl.NumberFormat>()

function moneyFormatter(currency: string, compact: boolean, decimals: boolean) {
  const locale = loc()
  const key = `${locale}|${currency}|${compact}|${decimals}`
  let f = moneyCache.get(key)
  if (!f) {
    f = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      notation: compact ? 'compact' : 'standard',
      minimumFractionDigits: compact ? 0 : decimals ? 2 : 0,
      maximumFractionDigits: compact ? 1 : decimals ? 2 : 0,
    })
    moneyCache.set(key, f)
  }
  return f
}

export interface MoneyOptions {
  currency?: string
  compact?: boolean
  decimals?: boolean
  /** Prefix "+" on positive values */
  signed?: boolean
  /** Drop the minus sign (for values already labelled as spend) */
  abs?: boolean
}

export function formatMoney(cents: number, opts: MoneyOptions = {}): string {
  const currency = opts.currency ?? useSettings.getState().currency
  const value = (opts.abs ? Math.abs(cents) : cents) / 100
  const text = moneyFormatter(currency, !!opts.compact, opts.decimals ?? true).format(value)
  return opts.signed && cents > 0 ? `+${text}` : text
}

const pctCache = new Map<string, Intl.NumberFormat>()
export function formatPercent(ratio: number, digits = 0): string {
  const locale = loc()
  const key = `${locale}|${digits}`
  let f = pctCache.get(key)
  if (!f) pctCache.set(key, (f = new Intl.NumberFormat(locale, { style: 'percent', minimumFractionDigits: digits, maximumFractionDigits: digits })))
  return f.format(ratio)
}

/** The currency symbol on its own ("$", "R$"), for amount inputs. */
export function currencySymbol(currency: string): string {
  return new Intl.NumberFormat(loc(), { style: 'currency', currency }).formatToParts(0).find((p) => p.type === 'currency')?.value ?? currency
}

/** Parses what someone typed in an amount field, honouring the locale's decimal comma. */
export function parseAmount(text: string): number {
  const t = text.trim()
  const comma = useSettings.getState().locale === 'pt-BR'
  const clean = comma ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '')
  return parseFloat(clean)
}

export function capitalize(s: string): string {
  return s.charAt(0).toLocaleUpperCase(loc()) + s.slice(1)
}

// ── Dates (all ledger dates are local calendar days, "YYYY-MM-DD") ─────

export function isoDay(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function parseDay(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function monthKey(iso: string | Date): string {
  return (typeof iso === 'string' ? iso : isoDay(iso)).slice(0, 7)
}

export function addDays(d: Date, n: number): Date {
  const out = new Date(d)
  out.setDate(out.getDate() + n)
  return out
}

export function addMonths(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth() + n, 1)
}

export function daysInMonth(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
}

const fmtCache = new Map<string, Intl.DateTimeFormat>()
function dateFormatter(name: string, opts: Intl.DateTimeFormatOptions) {
  const locale = loc()
  const key = `${locale}|${name}`
  let f = fmtCache.get(key)
  if (!f) {
    f = new Intl.DateTimeFormat(locale, opts)
    fmtCache.set(key, f)
  }
  return f
}

/** Any one-off date format in the current language. */
export function formatDate(d: Date, opts: Intl.DateTimeFormatOptions): string {
  return dateFormatter(JSON.stringify(opts), opts).format(d)
}

/** Portuguese abbreviations end in a dot ("dez."); charts read cleaner without it. */
const undot = (s: string) => s.replace(/\.$/, '').replace(/\. de /g, ' de ')

export function formatDay(iso: string, style: 'short' | 'long' | 'weekday' = 'short'): string {
  const d = parseDay(iso)
  if (style === 'long') return dateFormatter('long', { weekday: 'long', month: 'long', day: 'numeric' }).format(d)
  if (style === 'weekday') return undot(dateFormatter('weekday', { weekday: 'short', month: 'short', day: 'numeric' }).format(d))
  return undot(dateFormatter('short', { month: 'short', day: 'numeric' }).format(d))
}

export function formatMonth(key: string, style: 'short' | 'long' = 'short'): string {
  const [y, m] = key.split('-').map(Number)
  const text = dateFormatter(`m-${style}`, style === 'long' ? { month: 'long', year: 'numeric' } : { month: 'short' }).format(new Date(y, m - 1, 1))
  return style === 'long' ? capitalize(text) : undot(text)
}

export function relativeDay(iso: string, today = new Date()): string {
  const diff = Math.round((parseDay(isoDay(today)).getTime() - parseDay(iso).getTime()) / 86_400_000)
  const t = getT()
  if (diff === 0) return t('common.today')
  if (diff === 1) return t('common.yesterday')
  if (diff > 1 && diff < 7) return capitalize(dateFormatter('wd', { weekday: 'long' }).format(parseDay(iso)))
  return capitalize(formatDay(iso, 'weekday'))
}

export function greeting(d = new Date()): string {
  const t = getT()
  const h = d.getHours()
  if (h < 5) return t('greet.late')
  if (h < 12) return t('greet.morning')
  if (h < 18) return t('greet.afternoon')
  return t('greet.evening')
}

export function uid(prefix = ''): string {
  return prefix + crypto.randomUUID()
}
