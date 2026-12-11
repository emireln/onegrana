import { useT } from '@/i18n'
import { motion } from 'motion/react'
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { IconCheck, IconChevronDown, IconSearch } from '@/components/icons'
import { cn } from '@/lib/cn'
import { FloatingPanel } from './floating'

export interface SelectOption<T extends string = string> {
  value: T
  label: string
  /** Leading visual (diamond, logo, icon) */
  icon?: ReactNode
  hint?: string
  group?: string
}

interface SelectProps<T extends string> {
  value: T
  onChange: (value: T) => void
  options: SelectOption<T>[]
  /** Field variant shows a floating label above the value */
  label?: string
  variant?: 'field' | 'pill'
  placeholder?: string
  className?: string
  /** Show a filter box; defaults to on for long lists */
  searchable?: boolean
  mono?: boolean
}

/**
 * Listbox that matches the app (glass panel, spring highlight) instead of
 * the OS dropdown. Opens wherever there's room and never leaves the window.
 */
export function Select<T extends string>({ value, onChange, options, label, variant = 'field', placeholder, className, searchable, mono }: SelectProps<T>) {
  const t = useT()
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const typeahead = useRef({ text: '', at: 0 })
  const showSearch = searchable ?? options.length > 10

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? options.filter((o) => o.label.toLowerCase().includes(q) || o.hint?.toLowerCase().includes(q)) : options
  }, [options, query])
  const selected = options.find((o) => o.value === value)

  useEffect(() => {
    if (!open) return
    setQuery('')
    setActive(Math.max(0, options.findIndex((o) => o.value === value)))
  }, [open])

  useEffect(() => {
    if (!open) return
    const el = list.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)
    el?.scrollIntoView({ block: 'nearest' })
  }, [active, open])

  const choose = (v: T) => {
    onChange(v)
    setOpen(false)
    trigger.current?.focus()
  }

  const onKey = (e: React.KeyboardEvent) => {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault()
        setOpen(true)
      }
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((i) => Math.min(filtered.length - 1, i + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => Math.max(0, i - 1))
    } else if (e.key === 'Home') {
      e.preventDefault()
      setActive(0)
    } else if (e.key === 'End') {
      e.preventDefault()
      setActive(filtered.length - 1)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const o = filtered[active]
      if (o) choose(o.value)
    } else if (e.key === 'Tab') {
      setOpen(false)
    } else if (!showSearch && e.key.length === 1) {
      // Type-ahead: jump to the first option starting with what was typed
      const now = Date.now()
      typeahead.current.text = (now - typeahead.current.at > 600 ? '' : typeahead.current.text) + e.key.toLowerCase()
      typeahead.current.at = now
      const i = filtered.findIndex((o) => o.label.toLowerCase().startsWith(typeahead.current.text))
      if (i >= 0) setActive(i)
    }
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={onKey}
        className={cn(
          'group relative flex cursor-pointer items-center gap-2.5 text-left transition-colors duration-150 outline-none',
          variant === 'field'
            ? cn('h-[52px] w-full rounded-input border bg-surface px-3.5', open ? 'border-line-strong bg-surface-hover' : 'border-line hover:border-line-strong focus-visible:border-line-strong')
            : cn('h-9 rounded-full border bg-surface px-3.5 text-[13px]', open ? 'border-line-strong' : 'border-line hover:border-line-strong focus-visible:border-line-strong'),
          className,
        )}
      >
        {selected?.icon && <span className="grid shrink-0 place-items-center">{selected.icon}</span>}
        <span className="flex min-w-0 flex-1 flex-col">
          {variant === 'field' && label && <span className="text-[11px] leading-tight text-fg-muted">{label}</span>}
          <span className={cn('truncate text-fg', variant === 'field' ? 'text-sm' : '', mono && 'font-mono text-[12.5px]', !selected && 'text-fg-disabled')}>{selected?.label ?? placeholder ?? t('common.select')}</span>
        </span>
        <IconChevronDown size={15} className={cn('shrink-0 text-fg-muted transition-transform duration-200', open && 'rotate-180')} />
      </button>

      <FloatingPanel open={open} onClose={() => setOpen(false)} anchor={trigger} matchWidth className="min-w-48">
        {showSearch && (
          <label className="flex shrink-0 items-center gap-2 border-b border-line px-3.5">
            <IconSearch size={14} className="text-fg-muted" />
            <input
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setActive(0)
              }}
              onKeyDown={onKey}
              placeholder={t('common.filter')}
              className="h-10 flex-1 bg-transparent text-[13px] text-fg outline-none placeholder:text-fg-disabled"
            />
          </label>
        )}
        <div ref={list} id={`${id}-list`} role="listbox" tabIndex={-1} onKeyDown={onKey} className="min-h-0 flex-1 overflow-y-auto p-1.5">
          {filtered.map((o, i) => {
            const isSelected = o.value === value
            const showGroup = o.group && o.group !== filtered[i - 1]?.group
            return (
              <div key={o.value}>
                {showGroup && <div className="label-caps px-2.5 pt-2.5 pb-1">{o.group}</div>}
                <div
                  role="option"
                  aria-selected={isSelected}
                  data-index={i}
                  onPointerMove={() => setActive(i)}
                  onClick={() => choose(o.value)}
                  className={cn('relative flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] transition-colors', isSelected ? 'text-fg' : 'text-fg-subtle')}
                >
                  {active === i && <motion.span layoutId={`${id}-hl`} className="absolute inset-0 rounded-xl bg-surface-hover" transition={{ type: 'spring', stiffness: 600, damping: 40 }} />}
                  {o.icon && <span className="relative grid shrink-0 place-items-center">{o.icon}</span>}
                  <span className="relative min-w-0 flex-1">
                    <span className={cn('block truncate', mono && 'font-mono text-[12.5px]')}>{o.label}</span>
                    {o.hint && <span className="block truncate text-[11px] text-fg-muted">{o.hint}</span>}
                  </span>
                  {isSelected && <IconCheck size={14} className="relative shrink-0 text-accent-text" />}
                </div>
              </div>
            )
          })}
          {!filtered.length && <div className="px-3 py-4 text-center text-xs text-fg-muted">{t('common.noMatches')}</div>}
        </div>
      </FloatingPanel>
    </>
  )
}
