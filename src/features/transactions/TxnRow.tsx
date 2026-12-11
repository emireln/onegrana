import { useT } from '@/i18n'
import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import { IconFlow, IconTrendUp } from '@/components/icons'
import { CategoryMark } from '@/components/ui/Controls'
import { catColor, type TxnView } from '@/lib/aggregates'
import { formatMoney } from '@/lib/format'
import { cn, EASE } from '@/lib/cn'
import { findMerchant, type Merchant } from '@/lib/merchants'

export function TxnGlyph({ v, size = 34 }: { v: TxnView; size?: number }) {
  const merchant = v.kind === 'transfer' ? null : findMerchant(v.t.payee) ?? findMerchant(v.t.rawPayee)
  if (merchant) return <MerchantLogo merchant={merchant} size={size} />
  const color = v.kind === 'transfer' ? 'var(--bt-fg-muted)' : v.kind === 'adjustment' ? 'var(--cat-adjustment)' : catColor(v.group)
  return (
    <span className="grid shrink-0 place-items-center rounded-[11px] border border-line-muted" style={{ width: size, height: size, background: `color-mix(in oklab, ${color} 13%, var(--bt-surface))` }}>
      {v.kind === 'transfer' ? <IconFlow size={15} className="text-fg-muted" /> : v.kind === 'adjustment' ? <IconTrendUp size={15} className="text-fg-muted" /> : <CategoryMark color={color} size={9} />}
    </span>
  )
}

/** Brand logo on a light tile, so dark marks stay visible in the dark theme. */
export function MerchantLogo({ merchant, size = 34 }: { merchant: Merchant; size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center overflow-hidden rounded-[11px] border border-line-muted bg-white" style={{ width: size, height: size }} title={merchant.name}>
      <img src={merchant.logo} alt={merchant.name} loading="lazy" draggable={false} className="size-[78%] object-contain" />
    </span>
  )
}

export function amountClass(v: TxnView) {
  if (v.kind === 'income' || (v.kind === 'adjustment' && v.amount > 0)) return 'text-accent-text'
  if (v.kind === 'transfer') return 'text-fg-muted'
  return 'text-fg'
}

export function describe(v: TxnView) {
  if (v.kind === 'transfer') return `${v.account?.name ?? '—'} → ${v.counterAccount?.name ?? '—'}`
  return [v.category?.name, v.account?.name].filter(Boolean).join(' · ')
}

interface TxnRowProps {
  v: TxnView
  index?: number
  compact?: boolean
  trailing?: ReactNode
  onClick?: () => void
}

export function TxnRow({ v, index = 0, compact, trailing, onClick }: TxnRowProps) {
  const t = useT()
  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, y: 8, filter: 'blur(4px)' }}
      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      exit={{ opacity: 0, x: -12, transition: { duration: 0.18 } }}
      transition={{ duration: 0.4, delay: Math.min(index, 14) * 0.03, ease: EASE }}
      onClick={onClick}
      className={cn('group flex items-center gap-3 rounded-[14px] transition-colors hover:bg-surface-hover/60', compact ? 'px-2 py-2' : 'px-3 py-2.5')}
    >
      <TxnGlyph v={v} size={compact ? 32 : 36} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-[13.5px] font-medium text-fg">{v.t.payee}</span>
          {v.t.status === 'pending' && <span className="rounded-full border border-dashed border-line-strong px-1.5 font-mono text-[9.5px] tracking-wider text-fg-muted uppercase">{t('txn.pending')}</span>}
        </div>
        <div className="truncate text-xs text-fg-muted">{describe(v)}</div>
      </div>
      {trailing}
      <span className={cn('money tnum text-right text-[13.5px] font-medium', amountClass(v))}>{formatMoney(v.kind === 'transfer' ? Math.abs(v.amount) : v.amount, { signed: v.kind !== 'transfer' })}</span>
    </motion.div>
  )
}
