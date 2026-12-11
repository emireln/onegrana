import { useT } from '@/i18n'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { IconClose } from '@/components/icons'
import { cn, EASE } from '@/lib/cn'

interface DialogProps {
  open: boolean
  onClose: () => void
  children: ReactNode
  className?: string
  /** Hide the corner close button (e.g. command palette) */
  bare?: boolean
  align?: 'center' | 'top'
}

export function Dialog({ open, onClose, children, className, bare, align = 'center' }: DialogProps) {
  const t = useT()
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className={cn('fixed inset-0 z-50 flex justify-center p-6', align === 'center' ? 'items-center' : 'items-start pt-[14vh]')}>
          <motion.div
            className="absolute inset-0 bg-[var(--bt-overlay)] backdrop-blur-md"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={onClose}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            className={cn('relative w-full rounded-dialog border border-line bg-canvas shadow-[var(--shadow-pop)]', !/(^|\s)max-w-/.test(className ?? '') && 'max-w-lg', className)}
            initial={{ opacity: 0, scale: 0.96, y: 8, filter: 'blur(4px)' }}
            animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, scale: 0.97, y: 4, filter: 'blur(2px)', transition: { duration: 0.15 } }}
            transition={{ duration: 0.35, ease: EASE }}
          >
            {!bare && (
              <button onClick={onClose} aria-label={t('common.close')} className="absolute top-5 right-5 grid size-8 place-items-center rounded-full text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg">
                <IconClose size={16} />
              </button>
            )}
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
