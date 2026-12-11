import { useT } from '@/i18n'
import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useState } from 'react'
import { scaleBand, scaleLinear } from 'd3-scale'
import type { MonthFlow } from '@/lib/aggregates'
import { formatMoney, formatMonth } from '@/lib/format'
import { cn } from '@/lib/cn'
import { useSize } from './useSize'

const PAD = { top: 12, right: 4, bottom: 26, left: 4 }

/** Paired income/spend bars per month; bars spring up from the baseline. */
export function FlowBars({ data, height = 220 }: { data: MonthFlow[]; height?: number }) {
  const t = useT()
  const [ref, { width }] = useSize()
  const [hover, setHover] = useState<number | null>(null)

  const geo = useMemo(() => {
    if (!width) return null
    const x = scaleBand<string>().domain(data.map((d) => d.month)).range([PAD.left, width - PAD.right]).paddingInner(0.38).paddingOuter(0.12)
    const max = Math.max(1, ...data.flatMap((d) => [d.income, d.expense]))
    const y = scaleLinear().domain([0, max * 1.08]).range([height - PAD.bottom, PAD.top])
    const bw = Math.min(26, (x.bandwidth() - 4) / 2)
    return { x, y, bw }
  }, [width, height, data])

  const base = height - PAD.bottom
  const active = hover !== null ? data[hover] : null

  return (
    <div ref={ref} className="relative w-full" style={{ height }}>
      {geo && (
        <svg width={width} height={height}>
          <line x1={0} x2={width} y1={base + 0.5} y2={base + 0.5} stroke="var(--bt-border)" />
          {data.map((d, i) => {
            const cx = geo.x(d.month)! + geo.x.bandwidth() / 2
            const dim = hover !== null && hover !== i
            const bars = [
              { v: d.income, x: cx - geo.bw - 2, fill: 'var(--bt-accent)' },
              { v: d.expense, x: cx + 2, fill: 'var(--bt-fg-subtle)' },
            ]
            return (
              <g key={d.month} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} className="cursor-default">
                <rect x={geo.x(d.month)! - 6} y={0} width={geo.x.bandwidth() + 12} height={height} fill="transparent" />
                <motion.rect
                  x={geo.x(d.month)! - 6}
                  y={PAD.top - 4}
                  width={geo.x.bandwidth() + 12}
                  height={base - PAD.top + 4}
                  rx={12}
                  fill="var(--bt-surface-hover)"
                  initial={false}
                  animate={{ opacity: hover === i ? 0.6 : 0 }}
                  transition={{ duration: 0.2 }}
                />
                {bars.map((b, j) => {
                  const h = Math.max(2, base - geo.y(b.v))
                  return (
                    <motion.rect
                      key={j}
                      x={b.x}
                      width={geo.bw}
                      rx={Math.min(6, geo.bw / 2)}
                      fill={b.fill}
                      initial={{ y: base, height: 0 }}
                      animate={{ y: base - h, height: h, opacity: dim ? 0.28 : j === 1 ? 0.55 : 1 }}
                      transition={{ type: 'spring', stiffness: 120, damping: 18, delay: 0.15 + i * 0.07 + j * 0.05, opacity: { duration: 0.2, delay: 0 } }}
                    />
                  )
                })}
                <text x={cx} y={height - 6} textAnchor="middle" className={cn('font-mono text-[10px] uppercase transition-colors', hover === i ? 'fill-fg' : 'fill-fg-muted')}>
                  {formatMonth(d.month)}
                </text>
              </g>
            )
          })}
        </svg>
      )}
      <AnimatePresence>
        {active && geo && hover !== null && (
          <motion.div
            className="glass pointer-events-none absolute top-0 z-10 w-44 rounded-xl px-3 py-2.5 shadow-[var(--shadow-pop)]"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0, x: Math.min(Math.max(geo.x(active.month)! + geo.x.bandwidth() / 2 - 88, 0), width - 176) }}
            exit={{ opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 36 }}
          >
            <div className="font-mono text-[10px] tracking-wider text-fg-muted uppercase">{formatMonth(active.month, 'long')}</div>
            <div className="mt-1.5 space-y-1 text-xs">
              <Row label={t('common.in')} value={active.income} swatch="var(--bt-accent)" />
              <Row label={t('common.out')} value={active.expense} swatch="var(--bt-fg-subtle)" />
              <div className="border-t border-line pt-1">
                <Row label={t('common.net')} value={active.net} bold />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function Row({ label, value, swatch, bold }: { label: string; value: number; swatch?: string; bold?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="flex items-center gap-1.5 text-fg-muted">
        {swatch && <span className="size-1.5 rounded-full" style={{ background: swatch }} />}
        {label}
      </span>
      <span className={cn('money tnum', bold ? 'font-medium text-fg' : 'text-fg-subtle')}>{formatMoney(value, { decimals: false, signed: bold })}</span>
    </div>
  )
}
