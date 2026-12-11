import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import { cn, EASE } from '@/lib/cn'

interface CardProps {
  children: ReactNode
  className?: string
  /** Stagger index for the entrance animation */
  index?: number
}

export function Card({ children, className, index = 0 }: CardProps) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 14, filter: 'blur(8px)' }}
      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      transition={{ duration: 0.55, delay: 0.04 + index * 0.06, ease: EASE }}
      className={cn('relative rounded-card border border-line-muted bg-surface/70 p-5', className)}
    >
      {children}
    </motion.section>
  )
}

interface CardHeaderProps {
  label: string
  title?: ReactNode
  action?: ReactNode
  className?: string
}

export function CardHeader({ label, title, action, className }: CardHeaderProps) {
  return (
    <header className={cn('mb-4 flex items-start justify-between gap-3', className)}>
      <div className="min-w-0">
        <div className="label-caps">{label}</div>
        {title && <div className="mt-1.5 text-[15px] font-medium tracking-tight text-fg">{title}</div>}
      </div>
      {action}
    </header>
  )
}
