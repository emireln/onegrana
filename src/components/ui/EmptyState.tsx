import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import { TriAvatar } from '@/components/mascot'
import { cn, EASE } from '@/lib/cn'

/** A quiet placeholder: Tri, one line, and the action that fills the space. */
export function EmptyState({ title, action, className }: { title: string; action?: ReactNode; className?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8, filter: 'blur(6px)' }}
      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      transition={{ duration: 0.45, ease: EASE }}
      className={cn('flex flex-col items-center justify-center gap-4 py-14 text-center', className)}
    >
      <TriAvatar size={44} />
      <p className="text-[15px] font-medium text-fg-subtle">{title}</p>
      {action}
    </motion.div>
  )
}
