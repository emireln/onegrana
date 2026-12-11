import { useSettings } from '@/store/settings'

const moneyCache = new Map<string, Intl.NumberFormat>()

function moneyFormatter(currency: string, compact: boolean, decimals: boolean) {
  const key = `${currency}|${compact}|${decimals}`
  let f = moneyCache.get(key)
  if (!f) {
    f = new Intl.NumberFormat('en-US', {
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

export function formatPercent(ratio: number, digits = 0): string {
  return `${(ratio * 100).toFixed(digits)}%`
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
function dateFormatter(key: string, opts: Intl.DateTimeFormatOptions) {
  let f = fmtCache.get(key)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', opts)
    fmtCache.set(key, f)
  }
  return f
}

export function formatDay(iso: string, style: 'short' | 'long' | 'weekday' = 'short'): string {
  const d = parseDay(iso)
  if (style === 'long') return dateFormatter('long', { weekday: 'long', month: 'long', day: 'numeric' }).format(d)
  if (style === 'weekday') return dateFormatter('weekday', { weekday: 'short', month: 'short', day: 'numeric' }).format(d)
  return dateFormatter('short', { month: 'short', day: 'numeric' }).format(d)
}

export function formatMonth(key: string, style: 'short' | 'long' = 'short'): string {
  const [y, m] = key.split('-').map(Number)
  return dateFormatter(`m-${style}`, style === 'long' ? { month: 'long', year: 'numeric' } : { month: 'short' }).format(new Date(y, m - 1, 1))
}

export function relativeDay(iso: string, today = new Date()): string {
  const diff = Math.round((parseDay(isoDay(today)).getTime() - parseDay(iso).getTime()) / 86_400_000)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Yesterday'
  if (diff > 1 && diff < 7) return dateFormatter('wd', { weekday: 'long' }).format(parseDay(iso))
  return formatDay(iso, 'weekday')
}

export function greeting(d = new Date()): string {
  const h = d.getHours()
  if (h < 5) return 'Up late'
  if (h < 12) return 'Good morning'
  if (h < 18) return 'Good afternoon'
  return 'Good evening'
}

export function uid(prefix = ''): string {
  return prefix + crypto.randomUUID()
}
