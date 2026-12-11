import { useT } from '@/i18n'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { IconCalendar, IconChevronLeft, IconChevronRight } from '@/components/icons'
import { addDays, capitalize, formatDate, isoDay, parseDay } from '@/lib/format'
import { cn, EASE } from '@/lib/cn'
import { FloatingPanel } from './floating'


interface DatePickerProps {
  value: string
  onChange: (iso: string) => void
  label?: string
  className?: string
  /** Latest selectable day (ISO) */
  max?: string
}

/** Field-style trigger + calendar popover. Week starts on Monday. */
export function DatePicker({ value, onChange, label, className, max }: DatePickerProps) {
  const t = useT()
  const WEEKDAYS = t('date.weekdays').split(',')
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const selected = parseDay(value)
  const [view, setView] = useState(() => new Date(selected.getFullYear(), selected.getMonth(), 1))
  const [dir, setDir] = useState(0)
  const [focus, setFocus] = useState(value)
  const todayIso = isoDay(new Date())

  useEffect(() => {
    if (!open) return
    setView(new Date(selected.getFullYear(), selected.getMonth(), 1))
    setFocus(value)
  }, [open])

  const weeks = useMemo(() => {
    const first = new Date(view.getFullYear(), view.getMonth(), 1)
    const start = addDays(first, -((first.getDay() + 6) % 7))
    return Array.from({ length: 6 }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(start, w * 7 + d)))
  }, [view])

  const shift = (months: number) => {
    setDir(months)
    setView((v) => new Date(v.getFullYear(), v.getMonth() + months, 1))
  }

  const pick = (iso: string) => {
    if (max && iso > max) return
    onChange(iso)
    setOpen(false)
    trigger.current?.focus()
  }

  const onKey = (e: React.KeyboardEvent) => {
    const moves: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
    if (!open) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault()
        setOpen(true)
      }
      return
    }
    if (e.key in moves) {
      e.preventDefault()
      const next = addDays(parseDay(focus), moves[e.key])
      setFocus(isoDay(next))
      if (next.getMonth() !== view.getMonth() || next.getFullYear() !== view.getFullYear()) shift(next < view ? -1 : 1)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      pick(focus)
    } else if (e.key === 'PageUp' || e.key === 'PageDown') {
      e.preventDefault()
      shift(e.key === 'PageUp' ? -1 : 1)
    }
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={onKey}
        className={cn(
          'relative flex h-[52px] w-full cursor-pointer items-center gap-2.5 rounded-input border bg-surface px-3.5 text-left transition-colors outline-none',
          open ? 'border-line-strong bg-surface-hover' : 'border-line hover:border-line-strong focus-visible:border-line-strong',
          className,
        )}
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-[11px] leading-tight text-fg-muted">{label ?? t('common.date')}</span>
          <span className="truncate text-sm text-fg">{value === todayIso ? t('common.today') : capitalize(formatDate(selected, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }))}</span>
        </span>
        <IconCalendar size={16} className="shrink-0 text-fg-muted" />
      </button>

      <FloatingPanel open={open} onClose={() => setOpen(false)} anchor={trigger} align="end" role="dialog" className="w-[296px] p-3">
        <div onKeyDown={onKey}>
          <header className="flex items-center justify-between px-1 pb-2">
            <button type="button" onClick={() => shift(-1)} aria-label={t('date.prevMonth')} className="grid size-8 cursor-pointer place-items-center rounded-full text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg">
              <IconChevronLeft size={16} />
            </button>
            <AnimatePresence mode="popLayout" initial={false} custom={dir}>
              <motion.span
                key={view.toISOString()}
                custom={dir}
                initial={{ opacity: 0, y: dir >= 0 ? 8 : -8, filter: 'blur(3px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, y: dir >= 0 ? -8 : 8, filter: 'blur(3px)' }}
                transition={{ duration: 0.22, ease: EASE }}
                className="flex items-center gap-1 text-[13.5px] font-medium text-fg"
              >
                {capitalize(formatDate(view, { month: 'long', year: 'numeric' }))}
              </motion.span>
            </AnimatePresence>
            <button type="button" onClick={() => shift(1)} aria-label={t('date.nextMonth')} className="grid size-8 cursor-pointer place-items-center rounded-full text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg">
              <IconChevronRight size={16} />
            </button>
          </header>

          <div className="grid grid-cols-7 pb-1">
            {WEEKDAYS.map((d, i) => (
              <span key={i} className="py-1 text-center font-mono text-[10px] tracking-wider text-fg-muted uppercase">
                {d}
              </span>
            ))}
          </div>

          <div className="relative overflow-hidden">
            <AnimatePresence mode="popLayout" initial={false} custom={dir}>
              <motion.div
                key={view.toISOString()}
                initial={{ opacity: 0, x: dir >= 0 ? 28 : -28 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: dir >= 0 ? -28 : 28 }}
                transition={{ duration: 0.26, ease: EASE }}
                className="grid grid-cols-7 gap-y-0.5"
              >
                {weeks.flat().map((d) => {
                  const iso = isoDay(d)
                  const outside = d.getMonth() !== view.getMonth()
                  const isSel = iso === value
                  const isToday = iso === todayIso
                  const disabled = !!max && iso > max
                  return (
                    <button
                      key={iso}
                      type="button"
                      disabled={disabled}
                      onClick={() => pick(iso)}
                      onPointerEnter={() => setFocus(iso)}
                      className={cn(
                        'relative mx-auto grid size-9 cursor-pointer place-items-center rounded-full text-[13px] tnum transition-colors duration-150',
                        outside ? 'text-fg-disabled' : 'text-fg-subtle',
                        !isSel && focus === iso && 'bg-surface-hover text-fg',
                        disabled && 'cursor-not-allowed opacity-30',
                      )}
                    >
                      {isSel && <motion.span layoutId="dp-selected" className="absolute inset-0 rounded-full bg-accent" transition={{ type: 'spring', stiffness: 520, damping: 34 }} />}
                      <span className={cn('relative', isSel && 'font-semibold text-accent-fg')}>{d.getDate()}</span>
                      {isToday && !isSel && <span className="absolute bottom-1 size-1 rounded-full bg-accent" />}
                    </button>
                  )
                })}
              </motion.div>
            </AnimatePresence>
          </div>

          <footer className="mt-2 flex gap-1.5 border-t border-line pt-2.5">
            {[
              { label: t('common.today'), iso: todayIso },
              { label: t('common.yesterday'), iso: isoDay(addDays(new Date(), -1)) },
            ].map((q) => (
              <button
                key={q.label}
                type="button"
                onClick={() => pick(q.iso)}
                className={cn('h-7 cursor-pointer rounded-full px-3 text-xs transition-colors', value === q.iso ? 'bg-surface-pressed text-fg' : 'text-fg-muted hover:bg-surface-hover hover:text-fg')}
              >
                {q.label}
              </button>
            ))}
          </footer>
        </div>
      </FloatingPanel>
    </>
  )
}
