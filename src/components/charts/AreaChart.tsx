import { AnimatePresence, motion } from 'motion/react'
import { useId, useMemo, useState } from 'react'
import { bisector, extent } from 'd3-array'
import { scaleLinear, scaleTime } from 'd3-scale'
import { area, curveMonotoneX, line } from 'd3-shape'
import { formatDay, formatMoney, parseDay, formatDate } from '@/lib/format'
import { EASE } from '@/lib/cn'
import { useSize } from './useSize'

export interface SeriesPoint {
  date: string
  value: number
}

interface AreaChartProps {
  data: SeriesPoint[]
  height?: number
  color?: string
  /** Changing this replays the draw animation */
  animationKey?: string
  showGrid?: boolean
  valueLabel?: (v: number) => string
}

const PAD = { top: 16, right: 56, bottom: 26, left: 4 }

/**
 * Line draws itself left→right, the area fades up behind it, and a crosshair
 * + tooltip glide between points on hover.
 */
/** Short axis dates; Portuguese abbreviations lose their trailing dot ("12 de dez." → "12 dez"). */
function tickLabel(d: Date, monthOnly: boolean) {
  const text = formatDate(d, monthOnly ? { month: 'short' } : { month: 'short', day: 'numeric' })
  return text.replace(/\. de /g, ' ').replace(/ de /g, ' ').replace(/\.$/, '')
}

export function AreaChart({ data, height = 240, color = 'var(--chart-accent)', animationKey, showGrid = true, valueLabel = (v) => formatMoney(v, { compact: true }) }: AreaChartProps) {
  const [ref, { width }] = useSize()
  const gid = useId().replace(/:/g, '')
  const [hover, setHover] = useState<number | null>(null)

  const geo = useMemo(() => {
    if (!width || data.length < 2) return null
    const dates = data.map((d) => parseDay(d.date))
    const [lo, hi] = extent(data, (d) => d.value) as [number, number]
    const span = hi - lo || Math.abs(hi) || 1
    const x = scaleTime().domain([dates[0], dates[dates.length - 1]]).range([PAD.left, width - PAD.right])
    const y = scaleLinear().domain([lo - span * 0.12, hi + span * 0.08]).nice(4).range([height - PAD.bottom, PAD.top])
    const pts = data.map((d, i) => ({ x: x(dates[i]), y: y(d.value), d }))
    const lineD = line<(typeof pts)[number]>().x((p) => p.x).y((p) => p.y).curve(curveMonotoneX)(pts) ?? ''
    const areaD = area<(typeof pts)[number]>().x((p) => p.x).y0(height - PAD.bottom).y1((p) => p.y).curve(curveMonotoneX)(pts) ?? ''
    const ticksX = x.ticks(Math.max(2, Math.floor(width / 120))).map((t) => ({ x: x(t), label: tickLabel(t, data.length > 120) }))
    return { pts, lineD, areaD, ticksY: y.ticks(4).map((v) => ({ y: y(v), v })), ticksX }
  }, [width, height, data])

  const key = animationKey ?? `${data.length}-${data[0]?.date}`
  const active = hover !== null && geo ? geo.pts[hover] : null
  const last = geo?.pts[geo.pts.length - 1]

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    if (!geo) return
    const bounds = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - bounds.left + PAD.left
    const i = bisector<(typeof geo.pts)[number], number>((p) => p.x).center(geo.pts, px)
    setHover(i)
  }

  return (
    <div ref={ref} className="relative w-full select-none" style={{ height }}>
      {geo && (
        <svg width={width} height={height} className="overflow-visible">
          <defs>
            <linearGradient id={`fill-${gid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.26} />
              <stop offset="70%" stopColor={color} stopOpacity={0.04} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
            <clipPath id={`reveal-${gid}`}>
              <motion.rect key={key} x={0} y={0} height={height} initial={{ width: 0 }} animate={{ width }} transition={{ duration: 1.25, ease: EASE }} />
            </clipPath>
          </defs>

          {showGrid &&
            geo.ticksY.map((t, i) => (
              <g key={t.v}>
                <motion.line
                  x1={PAD.left}
                  x2={width - PAD.right + 8}
                  y1={t.y}
                  y2={t.y}
                  stroke="var(--chart-grid)"
                  strokeDasharray="2 4"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: i * 0.05 }}
                />
                <text x={width - PAD.right + 14} y={t.y} dy="0.32em" className="money fill-fg-muted font-mono text-[10px] tnum">
                  {valueLabel(t.v)}
                </text>
              </g>
            ))}
          {geo.ticksX.map((t) => (
            <text key={t.x} x={t.x} y={height - 6} textAnchor="middle" className="fill-fg-muted font-mono text-[10px]">
              {t.label}
            </text>
          ))}

          <g clipPath={`url(#reveal-${gid})`}>
            <motion.path key={`a${key}`} d={geo.areaD} fill={`url(#fill-${gid})`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.9, delay: 0.25 }} />
          </g>
          <motion.path
            key={`l${key}`}
            d={geo.lineD}
            fill="none"
            stroke={color}
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 1.25, ease: EASE }}
          />

          {last && hover === null && (
            <motion.g key={`end${key}`} initial={{ opacity: 0, scale: 0 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 1.1, type: 'spring', stiffness: 400, damping: 20 }} style={{ transformOrigin: `${last.x}px ${last.y}px` }}>
              <circle cx={last.x} cy={last.y} r={8} fill={color} opacity={0.25} className="ping" style={{ transformOrigin: `${last.x}px ${last.y}px` }} />
              <circle cx={last.x} cy={last.y} r={3.5} fill={color} stroke="var(--bt-background)" strokeWidth={2} />
            </motion.g>
          )}

          <AnimatePresence>
            {active && (
              <motion.g initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
                <motion.line y1={PAD.top} y2={height - PAD.bottom} stroke="var(--bt-border-strong)" strokeDasharray="3 3" initial={false} animate={{ x1: active.x, x2: active.x }} transition={{ type: 'spring', stiffness: 500, damping: 40 }} />
                <motion.circle r={4.5} fill={color} stroke="var(--bt-background)" strokeWidth={2.5} initial={false} animate={{ cx: active.x, cy: active.y }} transition={{ type: 'spring', stiffness: 500, damping: 40 }} />
              </motion.g>
            )}
          </AnimatePresence>

          <rect x={PAD.left} y={0} width={Math.max(0, width - PAD.left - PAD.right)} height={height} fill="transparent" onPointerMove={onMove} onPointerLeave={() => setHover(null)} />
        </svg>
      )}

      <AnimatePresence>
        {active && geo && (
          <motion.div
            className="glass pointer-events-none absolute top-0 z-10 rounded-xl px-3 py-2 shadow-[var(--shadow-pop)]"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0, x: Math.min(Math.max(active.x - 70, 0), width - 150) }}
            exit={{ opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 36 }}
          >
            <div className="font-mono text-[10px] tracking-wider text-fg-muted uppercase">{formatDay(active.d.date, 'weekday')}</div>
            <div className="money tnum mt-0.5 text-sm font-medium text-fg">{formatMoney(active.d.value)}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
