import { useT } from '@/i18n'
import { motion } from 'motion/react'
import { useMemo, useState } from 'react'
import { Page } from '@/components/layout/Page'
import { Card } from '@/components/ui/Card'
import { Money } from '@/components/ui/AnimatedNumber'
import { Segmented } from '@/components/ui/Controls'
import { AreaChart } from '@/components/charts/AreaChart'
import { Sparkline } from '@/components/charts/Mini'
import { IconPlus } from '@/components/icons'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { SUBTYPE_ICON } from '@/features/accounts/subtypes'
import { useUi } from '@/store/ui'
import { useLedgerIndex } from '@/store/ledger'
import { balanceSeries, netWorth, type LedgerIndex } from '@/lib/aggregates'
import type { Account } from '@/lib/types'
import { cn, EASE } from '@/lib/cn'

const SUBTYPE = SUBTYPE_ICON

type Scope = 'all' | 'asset' | 'liability'

export function AccountsPage() {
  const t = useT()
  const idx = useLedgerIndex()!
  const [scope, setScope] = useState<Scope>('all')

  const accounts = idx.snap.accounts.filter((a) => !a.archived)
  const archived = idx.snap.accounts.filter((a) => a.archived)
  const activeIds = accounts.map((a) => a.id)
  const ids = scope === 'all' ? activeIds : accounts.filter((a) => a.kind === scope).map((a) => a.id)
  const series = useMemo(() => balanceSeries(idx, 180, ids).map((p) => (scope === 'liability' ? { ...p, value: -p.value } : p)), [idx, scope, ids?.join()])
  const assets = accounts.filter((a) => a.kind === 'asset')
  const liabilities = accounts.filter((a) => a.kind === 'liability')
  const sum = (list: Account[]) => list.reduce((s, a) => s + (idx.balances.get(a.id) ?? 0), 0)

  return (
    <Page
      eyebrow={t('accounts.count', { count: accounts.length })}
      title={t('nav.accounts')}
      actions={
        <Button size="sm" onClick={() => useUi.getState().setAccountDialog('new')}>
          <IconPlus size={15} /> {t('account.new')}
        </Button>
      }
    >
      {!accounts.length && !archived.length ? (
        <EmptyState
          title={t('empty.accounts')}
          action={
            <Button onClick={() => useUi.getState().setAccountDialog('new')}>
              <IconPlus size={15} /> {t('account.add')}
            </Button>
          }
        />
      ) : (
      <>
      <Card className="mb-6">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="flex gap-10">
            <Figure label={t('common.netWorth')} cents={netWorth(idx, activeIds)} big />
            <Figure label={t('common.assets')} cents={sum(assets)} />
            <Figure label={t('common.debts')} cents={-sum(liabilities)} />
          </div>
          <Segmented
            value={scope}
            onChange={setScope}
            options={[
              { value: 'all', label: t('common.netWorth') },
              { value: 'asset', label: t('common.assets') },
              { value: 'liability', label: t('common.debts') },
            ]}
          />
        </div>
        <div className="mt-5">
          <AreaChart data={series} height={220} animationKey={scope} color={scope === 'liability' ? 'var(--bt-expense)' : 'var(--chart-accent)'} />
        </div>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Group idx={idx} title={t('common.assets')} total={sum(assets)} accounts={assets} offset={0} />
        <Group idx={idx} title={t('common.liabilities')} total={sum(liabilities)} accounts={liabilities} offset={assets.length} />
      </div>
      {archived.length > 0 && (
        <div className="mt-8 opacity-70">
          <Group idx={idx} title={t('account.archivedGroup')} total={sum(archived)} accounts={archived} offset={accounts.length} />
        </div>
      )}
      </>
      )}
    </Page>
  )
}

function Group({ idx, title, total, accounts, offset }: { idx: LedgerIndex; title: string; total: number; accounts: Account[]; offset: number }) {
    return (
      <section>
        <header className="mb-2 flex items-baseline justify-between px-1">
          <h2 className="label-caps">{title}</h2>
          <Money cents={total} className="font-mono text-xs text-fg-muted" decimals={false} />
        </header>
        <div className="space-y-2">
          {accounts.map((a, i) => (
            <AccountRow key={a.id} idx={idx} account={a} index={offset + i} />
          ))}
        </div>
      </section>
    )
  }

function AccountRow({ idx, account, index }: { idx: LedgerIndex; account: Account; index: number }) {
    const t = useT()
    const Glyph = SUBTYPE[account.subtype]
    const label = t(`subtype.${account.subtype}`)
    const balance = idx.balances.get(account.id) ?? 0
    const trend = balanceSeries(idx, 90, [account.id]).filter((_, i) => i % 3 === 0).map((p) => p.value)
    const up = trend[trend.length - 1] >= trend[0]
    return (
      <motion.div
        initial={{ opacity: 0, y: 10, filter: 'blur(6px)' }}
        animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
        transition={{ duration: 0.45, delay: 0.15 + index * 0.05, ease: EASE }}
        role="button"
        tabIndex={0}
        onClick={() => useUi.getState().setAccountDialog(account)}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), useUi.getState().setAccountDialog(account))}
        className="flex cursor-pointer items-center gap-4 rounded-[18px] border border-line-muted bg-surface/60 px-4 py-3.5 transition-colors outline-none hover:bg-surface focus-visible:border-line-strong"
      >
        <span className="grid size-10 place-items-center rounded-[12px] border border-line bg-canvas text-fg-subtle">
          <Glyph size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] font-medium text-fg">{account.name}</div>
          <div className="truncate text-xs text-fg-muted">{[label, account.institution].filter(Boolean).join(' · ')}</div>
        </div>
        <Sparkline values={trend} width={88} height={30} color={account.kind === 'liability' ? 'var(--bt-fg-muted)' : up ? 'var(--chart-accent)' : 'var(--bt-expense)'} delay={0.3 + index * 0.05} />
        <Money cents={balance} className={cn('w-28 text-right text-[14px] font-medium', balance < 0 ? 'text-fg-subtle' : 'text-fg')} />
      </motion.div>
    )
}

function Figure({ label, cents, big }: { label: string; cents: number; big?: boolean }) {
  return (
    <div>
      <div className="label-caps">{label}</div>
      <Money cents={cents} rolling decimals={false} className={cn('mt-2 font-semibold tracking-tight text-fg', big ? 'text-[36px] tracking-[-0.03em]' : 'text-[22px] text-fg-subtle')} />
    </div>
  )
}
