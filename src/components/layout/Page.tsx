import { useSettings } from '@/store/settings'
import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import { cn, EASE } from '@/lib/cn'

interface PageProps {
  title: ReactNode
  eyebrow?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
  /** Full-bleed pages (chat) manage their own scrolling */
  bleed?: boolean
}

export function Page({ title, eyebrow, actions, children, className, bleed }: PageProps) {
  const widget = useSettings((st) => st.mascotWidget)
  return (
    <div className={cn('flex h-full flex-col', !bleed && 'overflow-y-auto')}>
      <header className="sticky top-0 z-10 flex shrink-0 items-end justify-between gap-4 bg-gradient-to-b from-canvas via-canvas/95 to-canvas/0 px-8 pt-7 pb-5">
        <motion.div initial={{ opacity: 0, y: 6, filter: 'blur(4px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} transition={{ duration: 0.45, ease: EASE }}>
          {eyebrow && <div className="label-caps mb-1.5">{eyebrow}</div>}
          <h1 className="text-[26px] leading-tight font-semibold tracking-[-0.025em] text-fg">{title}</h1>
        </motion.div>
        {actions && (
          <motion.div className="flex items-center gap-2" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4, delay: 0.1 }}>
            {actions}
          </motion.div>
        )}
      </header>
      {/* Room at the end so Tri, floating at the bottom right, never covers the last row */}
      <div className={cn(bleed ? 'min-h-0 flex-1' : cn('px-8', widget ? 'pb-32' : 'pb-10'), className)}>{children}</div>
    </div>
  )
}
