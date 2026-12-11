import { motion } from 'motion/react'
import logoDark from '@/assets/brand/logo-dark.png'
import logoLight from '@/assets/brand/logo-light.png'
import { cn, EASE } from '@/lib/cn'

interface LogoProps {
  size?: number
  /** Fade the mark in on mount (splash, auth) */
  animate?: boolean
  className?: string
  /** auto follows the theme; force one when the backdrop doesn't */
  tone?: 'auto' | 'dark' | 'light'
}

/**
 * The Buckstree mark from the brand files: white trunk for dark surfaces,
 * black trunk for light ones. Both are stacked and the theme picks one.
 */
export function LogoMark({ size = 28, animate = false, className, tone = 'auto' }: LogoProps) {
  const img = (src: string, cls: string) => (
    <img src={src} width={size} height={size} alt="" draggable={false} className={cn('[grid-area:1/1] size-full select-none', cls)} />
  )
  return (
    <motion.span
      role="img"
      aria-label="Buckstree"
      className={cn('inline-grid shrink-0', className)}
      style={{ width: size, height: size }}
      initial={animate ? { opacity: 0, scale: 0.85, y: 6, filter: 'blur(6px)' } : false}
      animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }}
      transition={{ duration: 0.6, ease: EASE }}
    >
      {tone !== 'light' && img(logoDark, tone === 'auto' ? 'hidden dark:block' : '')}
      {tone !== 'dark' && img(logoLight, tone === 'auto' ? 'block dark:hidden' : '')}
    </motion.span>
  )
}

/** "buckstree" set in Unbounded — wide, geometric, a little playful. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={className} style={{ fontFamily: 'var(--font-display)', fontWeight: 600, letterSpacing: '-0.045em', lineHeight: 1 }}>
      bucks<span style={{ color: 'var(--bt-accent-text)' }}>tree</span>
    </span>
  )
}
