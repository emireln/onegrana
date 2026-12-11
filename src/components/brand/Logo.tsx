import { motion } from 'motion/react'
import { cn, EASE } from '@/lib/cn'

interface LogoProps {
  size?: number
  /** Fade the mark in on mount (splash, auth) */
  animate?: boolean
  className?: string
}

/**
 * The onegrana mark: the O of "one", a bold geometric ring. Drawn in
 * currentColor, so it is white on dark surfaces and black on light ones.
 */
export function LogoMark({ size = 28, animate = false, className }: LogoProps) {
  return (
    <motion.svg
      role="img"
      aria-label="onegrana"
      viewBox="0 0 100 100"
      width={size}
      height={size}
      className={cn('shrink-0 text-fg', className)}
      initial={animate ? { opacity: 0, scale: 0.85, y: 6, filter: 'blur(6px)' } : false}
      animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }}
      transition={{ duration: 0.6, ease: EASE }}
    >
      <circle cx="50" cy="50" r="38" fill="none" stroke="currentColor" strokeWidth="20" />
    </motion.svg>
  )
}

/** "onegrana" set in Unbounded: wide, geometric, a little playful. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={className} style={{ fontFamily: 'var(--font-display)', fontWeight: 600, letterSpacing: '-0.045em', lineHeight: 1 }}>
      onegrana
    </span>
  )
}
