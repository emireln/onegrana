import { motion } from 'motion/react'
import { useMemo } from 'react'
import { formatMoney, type MoneyOptions } from '@/lib/format'
import { cn } from '@/lib/cn'

const DIGITS = '0123456789'

/**
 * Odometer-style number: each digit is a rolling column. Columns are keyed
 * from the right, so "1,240" → "12,400" rolls instead of re-mounting.
 */
export function RollingText({ text, className, delay = 0 }: { text: string; className?: string; delay?: number }) {
  const chars = useMemo(() => [...text], [text])
  return (
    <span className={cn('tnum relative inline-flex overflow-hidden leading-none', className)} aria-label={text}>
      {chars.map((ch, i) => {
        const key = chars.length - i
        if (!DIGITS.includes(ch)) {
          return (
            <motion.span key={`s${key}${ch}`} aria-hidden initial={{ opacity: 0, y: '30%' }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay }} className="inline-block whitespace-pre">
              {ch}
            </motion.span>
          )
        }
        const digit = Number(ch)
        return (
          <span key={`d${key}`} aria-hidden className="relative inline-block h-[1em] overflow-hidden">
            <span className="invisible">0</span>
            <motion.span
              className="absolute inset-x-0 top-0 flex flex-col items-center"
              initial={{ y: '0em' }}
              animate={{ y: `${-digit}em` }}
              transition={{ type: 'spring', stiffness: 140, damping: 22, mass: 0.9, delay: delay + (chars.length - i) * 0.025 }}
            >
              {[...DIGITS].map((d) => (
                <span key={d} className="block h-[1em] leading-none">
                  {d}
                </span>
              ))}
            </motion.span>
          </span>
        )
      })}
    </span>
  )
}

interface MoneyProps extends MoneyOptions {
  cents: number
  className?: string
  /** Roll digits (hero numbers). Plain text otherwise. */
  rolling?: boolean
  delay?: number
}

/** Money figure; respects privacy mode via the `.money` class. */
export function Money({ cents, className, rolling, delay, ...opts }: MoneyProps) {
  const text = formatMoney(cents, opts)
  if (rolling) return <RollingText text={text} delay={delay} className={cn('money', className)} />
  return <span className={cn('money tnum', className)}>{text}</span>
}
