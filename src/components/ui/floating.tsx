/**
 * Collision-aware positioning for anything that floats (selects, popovers,
 * the calendar). Panels render in a portal with `position: fixed`, pick the
 * side with room, flip when the preferred side is cramped, clamp inside the
 * window and cap their height to the space they actually have.
 */
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { cn, EASE } from '@/lib/cn'

export type Side = 'top' | 'bottom' | 'left' | 'right'
export type Align = 'start' | 'center' | 'end'

interface Options {
  side?: Side
  align?: Align
  offset?: number
  /** Keep this far from the window edges */
  padding?: number
  /** Make the panel at least as wide as the trigger */
  matchWidth?: boolean
}

export interface FloatingState {
  style: CSSProperties
  side: Side
  /** Transform origin pointing back at the trigger, for scale-in animations */
  origin: string
  ready: boolean
}

const HIDDEN: FloatingState = { style: { position: 'fixed', top: 0, left: 0, visibility: 'hidden' }, side: 'bottom', origin: 'top left', ready: false }

export function useFloating(open: boolean, anchor: RefObject<HTMLElement | null>, panel: RefObject<HTMLElement | null>, opts: Options = {}): FloatingState {
  const { side = 'bottom', align = 'start', offset = 8, padding = 10, matchWidth = false } = opts
  const [state, setState] = useState<FloatingState>(HIDDEN)

  const compute = useCallback(() => {
    const a = anchor.current
    const p = panel.current
    if (!a || !p) return
    const r = a.getBoundingClientRect()
    const vw = window.innerWidth
    const vh = window.innerHeight
    const minWidth = matchWidth ? r.width : undefined
    // Measure natural size without the previous height cap
    const prevMax = p.style.maxHeight
    p.style.maxHeight = 'none'
    const w = Math.max(p.offsetWidth, minWidth ?? 0)
    const h = p.offsetHeight
    p.style.maxHeight = prevMax

    const vertical = side === 'top' || side === 'bottom'
    let chosen: Side = side
    let top = 0
    let left = 0
    let maxHeight: number | undefined

    if (vertical) {
      const below = vh - r.bottom - offset - padding
      const above = r.top - offset - padding
      if (side === 'bottom' && h > below && above > below) chosen = 'top'
      if (side === 'top' && h > above && below > above) chosen = 'bottom'
      const room = chosen === 'bottom' ? below : above
      maxHeight = Math.max(120, room)
      const height = Math.min(h, maxHeight)
      top = chosen === 'bottom' ? r.bottom + offset : r.top - offset - height
      left = align === 'start' ? r.left : align === 'end' ? r.right - w : r.left + r.width / 2 - w / 2
      left = Math.min(Math.max(left, padding), vw - w - padding)
    } else {
      const right = vw - r.right - offset - padding
      const leftRoom = r.left - offset - padding
      if (side === 'right' && w > right && leftRoom > right) chosen = 'left'
      if (side === 'left' && w > leftRoom && right > leftRoom) chosen = 'right'
      left = chosen === 'right' ? r.right + offset : r.left - offset - w
      left = Math.min(Math.max(left, padding), vw - w - padding)
      maxHeight = vh - padding * 2
      const height = Math.min(h, maxHeight)
      top = align === 'start' ? r.top : align === 'end' ? r.bottom - height : r.top + r.height / 2 - height / 2
      top = Math.min(Math.max(top, padding), vh - height - padding)
    }

    const originY = chosen === 'top' ? 'bottom' : chosen === 'bottom' ? 'top' : 'center'
    const originX = chosen === 'left' ? 'right' : chosen === 'right' ? 'left' : align === 'end' ? 'right' : align === 'center' ? 'center' : 'left'
    setState({
      style: { position: 'fixed', top, left, minWidth, maxHeight, zIndex: 70 },
      side: chosen,
      origin: `${originY} ${originX}`,
      ready: true,
    })
  }, [anchor, panel, side, align, offset, padding, matchWidth])

  useLayoutEffect(() => {
    // Keep the last position while closing so exit animations stay in place
    if (!open) return
    compute()
    const raf = requestAnimationFrame(compute)
    const ro = new ResizeObserver(compute)
    if (panel.current) ro.observe(panel.current)
    if (anchor.current) ro.observe(anchor.current)
    window.addEventListener('resize', compute)
    window.addEventListener('scroll', compute, true)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      window.removeEventListener('resize', compute)
      window.removeEventListener('scroll', compute, true)
    }
  }, [open, compute, anchor, panel])

  return state
}

/** Close on outside pointer-down (ignoring trigger + panel) and on Escape. */
export function useDismiss(open: boolean, onClose: () => void, refs: RefObject<HTMLElement | null>[]) {
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (refs.some((r) => r.current?.contains(e.target as Node))) return
      close.current()
    }
    // Capture so Escape closes the innermost floating layer, not the dialog under it
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      close.current()
    }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [open, refs])
}

interface FloatingPanelProps extends Options {
  open: boolean
  onClose: () => void
  anchor: RefObject<HTMLElement | null>
  children: ReactNode
  className?: string
  role?: string
}

/** Glass panel rendered in a portal, positioned by useFloating. */
export function FloatingPanel({ open, onClose, anchor, children, className, role, ...opts }: FloatingPanelProps) {
  const panel = useRef<HTMLDivElement>(null)
  const pos = useFloating(open, anchor, panel, opts)
  useDismiss(open, onClose, DISMISS_REFS(anchor, panel))
  const dy = pos.side === 'top' ? 6 : pos.side === 'bottom' ? -6 : 0
  const dx = pos.side === 'left' ? 6 : pos.side === 'right' ? -6 : 0
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          ref={panel}
          role={role}
          style={{ ...pos.style, transformOrigin: pos.origin }}
          initial={{ opacity: 0, scale: 0.96, x: dx, y: dy, filter: 'blur(4px)' }}
          animate={pos.ready ? { opacity: 1, scale: 1, x: 0, y: 0, filter: 'blur(0px)' } : undefined}
          exit={{ opacity: 0, scale: 0.97, filter: 'blur(2px)', transition: { duration: 0.12 } }}
          transition={{ duration: 0.24, ease: EASE }}
          className={cn('glass flex flex-col overflow-hidden rounded-[18px] shadow-[var(--shadow-pop)]', className)}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

const refCache = new WeakMap<object, RefObject<HTMLElement | null>[]>()
/** Stable [anchor, panel] array so useDismiss doesn't re-subscribe every render. */
function DISMISS_REFS(a: RefObject<HTMLElement | null>, p: RefObject<HTMLElement | null>) {
  let list = refCache.get(p)
  if (!list) {
    list = [a, p]
    refCache.set(p, list)
  }
  return list
}
