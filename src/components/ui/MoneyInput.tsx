import { forwardRef } from 'react'
import { intlLocale } from '@/i18n'
import { useSettings, type Locale } from '@/store/settings'
import { currencySymbol } from '@/lib/format'
import { Field } from './Field'

interface MoneyInputProps {
  /** Accept a leading minus (overdrafts) */
  allowNegative?: boolean
  label: string
  value: string
  onChange: (v: string) => void
  className?: string
  autoFocus?: boolean
  onEnter?: () => void
}

/** Text field for amounts: digits and one decimal separator, currency symbol on the right. */
export const MoneyInput = forwardRef<HTMLInputElement, MoneyInputProps>(function MoneyInput({ label, value, onChange, className, autoFocus, onEnter, allowNegative }, ref) {
  const currency = useSettings((s) => s.currency)
  const locale = useSettings((s) => s.locale)
  return (
    <Field
      ref={ref}
      label={label}
      value={value}
      inputMode="decimal"
      autoFocus={autoFocus}
      placeholder={locale === 'pt-BR' ? '0,00' : '0.00'}
      className={className}
      onChange={(e) => onChange(allowNegative ? e.target.value.replace(/[^\d.,-]/g, '').replace(/(?!^)-/g, '') : e.target.value.replace(/[^\d.,]/g, ''))}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && onEnter) {
          e.preventDefault()
          onEnter()
        }
      }}
      trailing={<span className="pr-2 text-sm text-fg-muted tnum">{currencySymbol(currency)}</span>}
    />
  )
})

/** Cents → editable text in the current locale ("1234.5" / "1234,5"). */
export function centsToInput(cents: number, locale: Locale): string {
  if (!cents) return ''
  return (cents / 100).toLocaleString(intlLocale(locale), { useGrouping: false, maximumFractionDigits: 2 })
}
