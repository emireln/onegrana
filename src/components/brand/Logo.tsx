import { motion } from 'motion/react'

const LEAVES = [
  // top
  { d: 'M256 70 305 120 305 190 256 240 206 190 206 120Z', facets: 'M256 70V168M206 120 256 168 305 120', ox: 256, oy: 240 },
  // left
  { d: 'M85 183H155L212 240V308H140L85 253Z', facets: 'M85 183 155 253M155 183V253M85 253H155', ox: 212, oy: 308 },
  // right
  { d: 'M427 183H357L300 240V308H372L427 253Z', facets: 'M427 183 357 253M357 183V253M427 253H357', ox: 300, oy: 308 },
]

interface LogoProps {
  size?: number
  /** Grow the tree on mount (splash, empty states) */
  animate?: boolean
  className?: string
}

/**
 * The Buckstree mark, redrawn as vector from the brand PNG: faceted lime
 * leaves on a trunk that follows the text colour (white on dark, black on light).
 */
export function LogoMark({ size = 28, animate = false, className }: LogoProps) {
  const ease = [0.22, 1, 0.36, 1] as const
  return (
    <svg width={size} height={size} viewBox="70 58 372 392" className={className} aria-label="Buckstree" role="img">
      <motion.g
        initial={animate ? { pathLength: 0, opacity: 0 } : false}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.7, ease }}
        fill="currentColor"
      >
        <path d="M245 442 248 300 252 172H260L264 300 267 442Z" />
      </motion.g>
      <g fill="none" stroke="currentColor" strokeWidth="8" strokeLinecap="round">
        <motion.path
          d="M256 362C250 318 206 296 156 255"
          initial={animate ? { pathLength: 0 } : false}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.55, delay: animate ? 0.35 : 0, ease }}
        />
        <motion.path
          d="M256 362C262 318 306 296 356 255"
          initial={animate ? { pathLength: 0 } : false}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.55, delay: animate ? 0.35 : 0, ease }}
        />
      </g>
      {LEAVES.map((leaf, i) => (
        <motion.g
          key={i}
          style={{ transformOrigin: `${leaf.ox}px ${leaf.oy}px`, transformBox: 'view-box' }}
          initial={animate ? { scale: 0, opacity: 0 } : false}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 16, delay: animate ? 0.6 + i * 0.12 : 0 }}
        >
          <path d={leaf.d} fill="#a1fc0c" />
          <path d={leaf.facets} fill="none" stroke="#5f9a00" strokeOpacity=".7" strokeWidth="3" />
        </motion.g>
      ))}
    </svg>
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
