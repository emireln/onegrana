import { motion } from 'motion/react'
import { useId } from 'react'
import { LOCALES, translator, type Locale } from '@/i18n'
import { cn } from '@/lib/cn'
import { useSettings } from '@/store/settings'

/** Hand-drawn flags: Windows renders flag emoji as plain letters. */
export function Flag({ locale, width = 22, className }: { locale: Locale; width?: number; className?: string }) {
  const id = useId()
  const height = Math.round(width * 0.7)
  return (
    <svg width={width} height={height} viewBox="0 0 30 21" className={cn('shrink-0 overflow-hidden rounded-[4px]', className)} aria-hidden>
      <defs>
        <clipPath id={`${id}-r`}>
          <rect width="30" height="21" rx="3" />
        </clipPath>
        <clipPath id={`${id}-c`}>
          <circle cx="15" cy="10.5" r="5.1" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id}-r)`}>
        {locale === 'en' ? (
          <>
            <rect width="30" height="21" fill="#f7f7f5" />
            {Array.from({ length: 7 }, (_, i) => (
              <rect key={i} y={(i * 2 * 21) / 13} width="30" height={21 / 13} fill="#c8202f" />
            ))}
            <rect width="13" height={(21 * 7) / 13} fill="#2a3a78" />
            {Array.from({ length: 4 }, (_, r) =>
              Array.from({ length: r % 2 ? 4 : 5 }, (_, c) => <circle key={`${r}-${c}`} cx={1.6 + c * 2.45 + (r % 2 ? 1.22 : 0)} cy={1.55 + r * 2.55} r="0.55" fill="#fff" />),
            )}
          </>
        ) : (
          <>
            <rect width="30" height="21" fill="#169b45" />
            <path d="M15 2.3 27.6 10.5 15 18.7 2.4 10.5Z" fill="#fcd116" />
            <circle cx="15" cy="10.5" r="5.1" fill="#1f3c88" />
            <path d="M9.4 9.3C12.6 8.3 17.4 8.8 20.8 11.6" stroke="#fff" strokeWidth="1.05" fill="none" clipPath={`url(#${id}-c)`} />
          </>
        )}
        <rect x="0.25" y="0.25" width="29.5" height="20.5" rx="2.8" fill="none" stroke="rgba(0,0,0,.18)" strokeWidth="0.5" />
      </g>
    </svg>
  )
}

interface SwitcherProps {
  value?: Locale
  onChange?: (locale: Locale) => void
  size?: 'sm' | 'md'
  className?: string
}

/** Two flags in a pill; each is labelled in its own language. Defaults to the app setting. */
export function LanguageSwitcher({ value, onChange, size = 'sm', className }: SwitcherProps) {
  const current = useSettings((s) => s.locale)
  const set = useSettings((s) => s.set)
  const active = value ?? current
  const pick = onChange ?? ((locale: Locale) => set({ locale }))
  const id = useId()
  const t = translator(active)

  return (
    <div role="radiogroup" aria-label={t('lang.label')} className={cn('inline-flex shrink-0 items-center gap-0.5 rounded-full border border-line bg-surface p-[3px]', className)}>
      {LOCALES.map((l) => {
        const on = l === active
        const name = t(`lang.${l}`)
        return (
          <button
            key={l}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={name}
            title={name}
            onClick={() => pick(l)}
            className={cn('relative grid cursor-pointer place-items-center rounded-full transition-opacity duration-200', size === 'sm' ? 'h-7 w-10' : 'h-9 w-12', on ? 'opacity-100' : 'opacity-45 hover:opacity-80')}
          >
            {on && <motion.span layoutId={`lang-${id}`} className="absolute inset-0 rounded-full bg-surface-pressed" transition={{ type: 'spring', stiffness: 520, damping: 36 }} />}
            <Flag locale={l} width={size === 'sm' ? 20 : 24} className="relative" />
          </button>
        )
      })}
    </div>
  )
}
