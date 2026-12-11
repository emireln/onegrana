import { useT } from '@/i18n'
import { animate, motion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { arc, pie } from 'd3-shape'
import { formatMoney, formatPercent } from '@/lib/format'
import { CategoryMark } from '@/components/ui/Controls'
import { cn } from '@/lib/cn'

export interface DonutSlice {
  id: string
  label: string
  value: number
  color: string
}

interface DonutProps {
  data: DonutSlice[]
  size?: number
  thickness?: number
  centerLabel?: string
}

/**
 * The ring sweeps open clockwise on mount; hovering a slice (or its legend
 * row) lifts it outward and swaps the centre readout.
 */
export function Donut({ data, size = 188, thickness = 14, centerLabel }: DonutProps) {
  const t = useT()
  const [sweep, setSweep] = useState(0)
  const [hover, setHover] = useState<string | null>(null)
  const total = data.reduce((s, d) => s + d.value, 0)
  const signature = data.map((d) => `${d.id}:${d.value}`).join('|')

  useEffect(() => {
    setSweep(0)
    const controls = animate(0, 1, { duration: 1.1, ease: [0.22, 1, 0.36, 1], delay: 0.15, onUpdate: setSweep })
    return () => controls.stop()
  }, [signature])

  const r = size / 2
  const arcs = useMemo(() => {
    const layout = pie<DonutSlice>().value((d) => d.value).sort(null).padAngle(0.022)(data)
    return layout.map((a) => ({ ...a, startAngle: a.startAngle * sweep, endAngle: a.endAngle * sweep }))
  }, [data, sweep])

  const shape = arc<{ startAngle: number; endAngle: number; padAngle: number }>().cornerRadius(thickness / 2.6)
  const active = data.find((d) => d.id === hover)

  return (
    <div className="flex items-center gap-6">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg viewBox={`${-r} ${-r} ${size} ${size}`} width={size} height={size} className="overflow-visible">
          <circle r={r - thickness / 2 - 1} fill="none" stroke="var(--bt-surface-hover)" strokeWidth={thickness} />
          {arcs.map((a) => {
            const lifted = hover === a.data.id
            const d = shape.innerRadius(r - thickness - (lifted ? 1 : 0) - 1).outerRadius(r - 1 + (lifted ? 4 : 0))(a) ?? ''
            return (
              <motion.path
                key={a.data.id}
                d={d}
                fill={a.data.color}
                animate={{ opacity: hover && !lifted ? 0.3 : 1 }}
                transition={{ duration: 0.2 }}
                onPointerEnter={() => setHover(a.data.id)}
                onPointerLeave={() => setHover(null)}
              />
            )
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <motion.div key={active?.id ?? 'total'} initial={{ opacity: 0, y: 4, filter: 'blur(4px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} transition={{ duration: 0.25 }}>
            <div className="label-caps">{active ? active.label : (centerLabel ?? t('chart.spent'))}</div>
            <div className="money tnum mt-1 text-xl font-semibold tracking-tight">{formatMoney(active?.value ?? total, { decimals: false })}</div>
            {active && <div className="mt-0.5 font-mono text-[11px] text-fg-muted">{formatPercent(active.value / (total || 1))}</div>}
          </motion.div>
        </div>
      </div>

      <ul className="min-w-0 flex-1 space-y-0.5">
        {data.slice(0, 7).map((d, i) => (
          <motion.li
            key={d.id}
            initial={{ opacity: 0, x: 8 }}
            animate={{ opacity: hover && hover !== d.id ? 0.45 : 1, x: 0 }}
            transition={{ delay: hover ? 0 : 0.3 + i * 0.05, duration: 0.3 }}
            onPointerEnter={() => setHover(d.id)}
            onPointerLeave={() => setHover(null)}
            className={cn('flex cursor-default items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13px] transition-colors', hover === d.id && 'bg-surface-hover')}
          >
            <CategoryMark color={d.color} />
            <span className="min-w-0 flex-1 truncate text-fg-subtle">{d.label}</span>
            <span className="font-mono text-[11px] text-fg-muted tnum">{formatPercent(d.value / (total || 1))}</span>
            <span className="money tnum w-[74px] text-right text-fg">{formatMoney(d.value, { decimals: false })}</span>
          </motion.li>
        ))}
      </ul>
    </div>
  )
}
