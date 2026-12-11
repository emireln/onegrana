import { useT } from '@/i18n'
import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useState } from 'react'
import { addDays, formatDay, formatMoney, isoDay } from '@/lib/format'

interface HeatmapProps {
  /** ISO date → amount */
  values: Map<string, number>
  weeks?: number
  today?: Date
}

const LEVELS = [0.07, 0.22, 0.42, 0.66, 1]

/** Calendar of daily spending; cells ripple in diagonally from the top-left. */
export function Heatmap({ values, weeks = 18, today = new Date() }: HeatmapProps) {
  const t = useT()
  const DAYS = t('chart.heatDays').split(',')
  const [hover, setHover] = useState<{ date: string; value: number; col: number; row: number } | null>(null)

  const grid = useMemo(() => {
    const end = new Date(today)
    const dow = (end.getDay() + 6) % 7 // Monday = 0
    const start = addDays(end, -dow - (weeks - 1) * 7)
    const nonZero = [...values.values()].filter((v) => v > 0).sort((a, b) => a - b)
    const q = (p: number) => nonZero[Math.floor(p * (nonZero.length - 1))] ?? 0
    const cuts = [q(0.25), q(0.5), q(0.75), q(0.92)]
    const level = (v: number) => (v <= 0 ? -1 : cuts.filter((c) => v > c).length)
    const cols = Array.from({ length: weeks }, (_, c) =>
      Array.from({ length: 7 }, (_, r) => {
        const d = addDays(start, c * 7 + r)
        const date = isoDay(d)
        const value = values.get(date) ?? 0
        return { date, value, level: level(value), future: d > end, monthStart: d.getDate() <= 7 && r === 0 }
      }),
    )
    return cols
  }, [values, weeks, today])

  return (
    <div className="relative">
      <div className="flex gap-[3px]">
        <div className="mr-1 grid grid-rows-7 gap-[3px] font-mono text-[9px] text-fg-muted">
          {DAYS.map((d, i) => (
            <span key={i} className="flex h-full items-center leading-none">
              {d}
            </span>
          ))}
        </div>
        {grid.map((col, c) => (
          <div key={c} className="grid flex-1 grid-rows-7 gap-[3px]">
            {col.map((cell, r) => (
              <motion.div
                key={cell.date}
                className="aspect-square rounded-[3px]"
                style={{
                  background: cell.future ? 'transparent' : cell.level < 0 ? 'var(--bt-surface-hover)' : `color-mix(in oklab, var(--bt-accent) ${LEVELS[cell.level] * 100}%, var(--bt-surface-hover))`,
                }}
                initial={{ opacity: 0, scale: 0.4 }}
                animate={{ opacity: 1, scale: hover?.date === cell.date ? 1.25 : 1 }}
                transition={{ type: 'spring', stiffness: 300, damping: 20, delay: hover ? 0 : 0.1 + (c + r) * 0.018 }}
                onPointerEnter={() => !cell.future && setHover({ date: cell.date, value: cell.value, col: c, row: r })}
                onPointerLeave={() => setHover(null)}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between">
        <AnimatePresence mode="wait">
          <motion.span key={hover?.date ?? 'legend'} initial={{ opacity: 0, y: 3 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -3 }} transition={{ duration: 0.15 }} className="text-xs text-fg-muted">
            {hover ? (
              <>
                {formatDay(hover.date, 'weekday')} · <span className="money tnum text-fg">{hover.value ? formatMoney(hover.value) : t('chart.noSpending')}</span>
              </>
            ) : (
              t('chart.lastWeeks', { count: weeks })
            )}
          </motion.span>
        </AnimatePresence>
        <span className="flex items-center gap-1 font-mono text-[9px] text-fg-muted">
          {t('chart.less')}
          {LEVELS.map((l) => (
            <span key={l} className="size-2.5 rounded-[2px]" style={{ background: `color-mix(in oklab, var(--bt-accent) ${l * 100}%, var(--bt-surface-hover))` }} />
          ))}
          {t('chart.more')}
        </span>
      </div>
    </div>
  )
}
