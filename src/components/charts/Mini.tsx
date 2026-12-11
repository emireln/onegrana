import { useT } from '@/i18n'
import { motion } from 'motion/react'
import { useId, useMemo } from 'react'
import { scaleLinear } from 'd3-scale'
import { area, curveMonotoneX, line } from 'd3-shape'
import { cn, EASE } from '@/lib/cn'

/** Tiny trend line for tiles and account rows. */
export function Sparkline({ values, width = 96, height = 32, color = 'var(--chart-accent)', delay = 0 }: { values: number[]; width?: number; height?: number; color?: string; delay?: number }) {
  const gid = useId().replace(/:/g, '')
  const paths = useMemo(() => {
    if (values.length < 2) return null
    const lo = Math.min(...values)
    const hi = Math.max(...values)
    const x = scaleLinear().domain([0, values.length - 1]).range([1, width - 1])
    const y = scaleLinear().domain([lo, hi === lo ? lo + 1 : hi]).range([height - 2, 2])
    const l = line<number>().x((_, i) => x(i)).y((v) => y(v)).curve(curveMonotoneX)(values) ?? ''
    const a = area<number>().x((_, i) => x(i)).y0(height).y1((v) => y(v)).curve(curveMonotoneX)(values) ?? ''
    return { l, a }
  }, [values, width, height])
  if (!paths) return null
  return (
    <svg width={width} height={height} className="overflow-visible">
      <defs>
        <linearGradient id={`sp-${gid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.22} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <motion.path d={paths.a} fill={`url(#sp-${gid})`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: delay + 0.5, duration: 0.6 }} />
      <motion.path d={paths.l} fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1, delay, ease: EASE }} />
    </svg>
  )
}

/**
 * Budget meter: the fill wipes in from the left; a tick marks where spending
 * would be if spread evenly over the month.
 */
export function Meter({ ratio, pace, state, delay = 0, className }: { ratio: number; pace?: number; state: 'calm' | 'watch' | 'over'; delay?: number; className?: string }) {
  const t = useT()
  const fill = state === 'over' ? 'var(--bt-expense)' : state === 'watch' ? 'var(--bt-warning)' : 'var(--bt-accent)'
  return (
    <div className={cn('relative h-1.5 w-full rounded-full bg-surface-hover', className)}>
      <motion.div
        className="absolute inset-y-0 left-0 rounded-full"
        style={{ background: fill, transformOrigin: 'left' }}
        initial={{ width: '0%' }}
        animate={{ width: `${Math.min(1, ratio) * 100}%` }}
        transition={{ type: 'spring', stiffness: 90, damping: 20, delay }}
      />
      {pace !== undefined && (
        <motion.div
          className="absolute -top-1 h-3.5 w-px bg-fg-muted"
          style={{ left: `${pace * 100}%` }}
          initial={{ opacity: 0, scaleY: 0 }}
          animate={{ opacity: 0.7, scaleY: 1 }}
          transition={{ delay: delay + 0.5, duration: 0.3 }}
          title={t('chart.evenPace')}
        />
      )}
    </div>
  )
}
