import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { cn, EASE, SPRING } from '@/lib/cn'

// ── Segmented control with a sliding pill ──────────────────────────────

interface SegmentedProps<T extends string> {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: ReactNode }[]
  size?: 'sm' | 'md'
  className?: string
}

export function Segmented<T extends string>({ value, onChange, options, size = 'sm', className }: SegmentedProps<T>) {
  const id = useId()
  return (
    <div role="tablist" className={cn('inline-flex rounded-full border border-line-muted bg-surface p-0.5', className)}>
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cn(
              'relative cursor-pointer rounded-full font-medium transition-colors duration-200',
              size === 'sm' ? 'h-7 px-3 text-xs' : 'h-9 px-4 text-[13px]',
              active ? 'text-fg' : 'text-fg-muted hover:text-fg-subtle',
            )}
          >
            {active && <motion.span layoutId={`seg-${id}`} className="absolute inset-0 rounded-full bg-surface-pressed" transition={SPRING} />}
            <span className="relative z-10 inline-flex items-center gap-1.5">{o.label}</span>
          </button>
        )
      })}
    </div>
  )
}

// ── Switch ──────────────────────────────────────────────────────────────

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn('relative h-6 w-10 shrink-0 cursor-pointer rounded-full transition-colors duration-200', checked ? 'bg-accent' : 'bg-surface-pressed')}
    >
      <motion.span
        className={cn('absolute top-0.5 left-0.5 size-5 rounded-full shadow-sm', checked ? 'bg-accent-fg' : 'bg-fg-muted')}
        animate={{ x: checked ? 16 : 0 }}
        transition={{ type: 'spring', stiffness: 520, damping: 30 }}
      />
    </button>
  )
}

// ── Tooltip ─────────────────────────────────────────────────────────────

export function Tooltip({ label, children, side = 'right', disabled }: { label: ReactNode; children: ReactNode; side?: 'right' | 'top' | 'bottom'; disabled?: boolean }) {
  const [open, setOpen] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const pos = {
    right: 'left-full top-1/2 ml-3 -translate-y-1/2',
    top: 'bottom-full left-1/2 mb-2 -translate-x-1/2',
    bottom: 'top-full left-1/2 mt-2 -translate-x-1/2',
  }[side]
  const offset = { right: { x: -4 }, top: { y: 4 }, bottom: { y: -4 } }[side]
  return (
    <span
      className="relative inline-flex"
      onPointerEnter={() => {
        window.clearTimeout(timer.current)
        timer.current = window.setTimeout(() => setOpen(true), 260)
      }}
      onPointerLeave={() => {
        window.clearTimeout(timer.current)
        setOpen(false)
      }}
      onPointerDown={() => setOpen(false)}
    >
      {children}
      <AnimatePresence>
        {open && !disabled && (
          <motion.span
            role="tooltip"
            initial={{ opacity: 0, ...offset }}
            animate={{ opacity: 1, x: 0, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
            transition={{ duration: 0.18, ease: EASE }}
            className={cn('pointer-events-none absolute z-50 rounded-lg border border-line bg-surface-pressed px-2.5 py-1.5 text-xs whitespace-nowrap text-fg shadow-[var(--shadow-pop)]', pos)}
          >
            {label}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  )
}

// ── Popover (anchored, click-outside to close) ─────────────────────────

interface PopoverProps {
  open: boolean
  onClose: () => void
  anchor: ReactNode
  children: ReactNode
  align?: 'start' | 'end'
  side?: 'top' | 'bottom'
  className?: string
}

export function Popover({ open, onClose, anchor, children, align = 'start', side = 'bottom', className }: PopoverProps) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => ref.current && !ref.current.contains(e.target as Node) && onClose()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  return (
    <div ref={ref} className="relative">
      {anchor}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: side === 'bottom' ? -6 : 6, filter: 'blur(4px)' }}
            animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.12 } }}
            transition={{ duration: 0.25, ease: EASE }}
            style={{ transformOrigin: `${side === 'bottom' ? 'top' : 'bottom'} ${align === 'start' ? 'left' : 'right'}` }}
            className={cn(
              'glass absolute z-40 min-w-56 rounded-[18px] p-1.5 shadow-[var(--shadow-pop)]',
              side === 'bottom' ? 'top-full mt-2' : 'bottom-full mb-2',
              align === 'start' ? 'left-0' : 'right-0',
              className,
            )}
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ── Small atoms ─────────────────────────────────────────────────────────

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return <kbd className={cn('inline-flex h-5 min-w-5 items-center justify-center rounded-md border border-line bg-surface px-1.5 font-mono text-[10.5px] text-fg-muted', className)}>{children}</kbd>
}

/** Diamond swatch — echoes the faceted leaves of the logo. */
export function CategoryMark({ color, size = 8, className }: { color: string; size?: number; className?: string }) {
  return <span className={cn('inline-block shrink-0 rotate-45 rounded-[1.5px]', className)} style={{ width: size, height: size, background: color }} />
}

export function Badge({ children, tone = 'neutral', className }: { children: ReactNode; tone?: 'neutral' | 'accent' | 'warning' | 'danger'; className?: string }) {
  const tones = {
    neutral: 'bg-surface-hover text-fg-muted',
    accent: 'bg-accent-subtle text-accent-text',
    warning: 'bg-warning/12 text-warning',
    danger: 'bg-expense/12 text-expense',
  }
  return <span className={cn('inline-flex h-5 items-center gap-1 rounded-full px-2 font-mono text-[10.5px] tracking-wide uppercase', tones[tone], className)}>{children}</span>
}
