import { EmptyState } from '@/components/ui/EmptyState'
import { Button } from '@/components/ui/Button'
import { useUi } from '@/store/ui'
import { useT } from '@/i18n'
import { motion } from 'motion/react'
import { useMemo } from 'react'
import { Page } from '@/components/layout/Page'
import { Card, CardHeader } from '@/components/ui/Card'
import { Money } from '@/components/ui/AnimatedNumber'
import { Badge, CategoryMark } from '@/components/ui/Controls'
import { Meter } from '@/components/charts/Mini'
import { IconCalendar, IconRepeat } from '@/components/icons'
import { useLedgerIndex } from '@/store/ledger'
import { budgetStatus, catColor, detectRecurring, safeToSpend } from '@/lib/aggregates'
import { daysInMonth, formatDay, formatMoney, formatPercent, formatDate, capitalize } from '@/lib/format'
import { cn, EASE } from '@/lib/cn'

export function BudgetsPage() {
  const t = useT()
  const idx = useLedgerIndex()!
  const today = useMemo(() => new Date(), [])
  const budgets = useMemo(() => budgetStatus(idx, today), [idx, today])
  const safe = useMemo(() => safeToSpend(idx, today), [idx, today])
  const recurring = useMemo(() => detectRecurring(idx, today), [idx, today])
  const limit = budgets.reduce((s, b) => s + b.limit, 0)
  const spent = budgets.reduce((s, b) => s + b.spent, 0)
  const pace = today.getDate() / daysInMonth(today)

  return (
    <Page eyebrow={capitalize(formatDate(today, { month: 'long', year: 'numeric' }))} title={t('nav.budgets')} actions={<Button variant="outline" size="sm" onClick={() => useUi.getState().setBudgetDialog(true)}>{t('budgets.edit')}</Button>}>
      {!budgets.length ? (
        <EmptyState
          className="py-24"
          title={t('empty.budgets')}
          action={<Button onClick={() => useUi.getState().setBudgetDialog(true)}>{t('budgets.set')}</Button>}
        />
      ) : (
      <div className="grid grid-cols-12 gap-4">
        <Card className="col-span-12">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="flex gap-10">
              <div>
                <div className="label-caps">{t('budgets.spent')}</div>
                <Money cents={spent} rolling decimals={false} className="mt-2 text-[36px] font-semibold tracking-[-0.03em] text-fg" />
              </div>
              <div>
                <div className="label-caps">{t('budgets.budgeted')}</div>
                <Money cents={limit} rolling decimals={false} className="mt-2 text-[22px] font-semibold text-fg-subtle" />
              </div>
              <div>
                <div className="label-caps">{t('budgets.safeDay')}</div>
                <Money cents={safe.perDay} rolling decimals={false} className="mt-2 text-[22px] font-semibold text-accent-text" />
              </div>
            </div>
            <div className="text-right text-xs text-fg-muted">
              {t('budgets.usedMonth', { used: formatPercent(spent / (limit || 1)), gone: formatPercent(pace) })}
            </div>
          </div>
          <Meter className="mt-5 h-2" ratio={spent / (limit || 1)} pace={pace} state={spent / limit > 1 ? 'over' : spent / limit > pace * 1.12 ? 'watch' : 'calm'} delay={0.2} />
        </Card>


        <div className="col-span-12 lg:col-span-8">
          <div className="space-y-2">
            {budgets.map((b, i) => (
              <motion.div
                key={b.category.id}
                initial={{ opacity: 0, y: 10, filter: 'blur(6px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                transition={{ duration: 0.45, delay: 0.15 + i * 0.05, ease: EASE }}
                className="rounded-[18px] border border-line-muted bg-surface/60 px-5 py-4"
              >
                <div className="flex items-center gap-3">
                  <CategoryMark color={catColor(b.category)} size={10} />
                  <span className="flex-1 text-[14px] font-medium text-fg">{b.category.name}</span>
                  {b.state !== 'calm' && <Badge tone={b.state === 'over' ? 'danger' : 'warning'}>{b.state === 'over' ? t('budgets.over') : t('budgets.ahead')}</Badge>}
                  <span className="text-[13px] text-fg-muted">
                    <span className={cn('money tnum font-medium', b.state === 'over' ? 'text-expense' : 'text-fg')}>{formatMoney(b.spent, { decimals: false })}</span>
                    <span className="money">{t('budgets.ofLimit', { limit: formatMoney(b.limit, { decimals: false }) })}</span>
                  </span>
                </div>
                <Meter className="mt-3" ratio={b.ratio} pace={b.pace} state={b.state} delay={0.3 + i * 0.06} />
                <div className="mt-2 flex justify-between text-xs text-fg-muted">
                  <span>{t('budgets.used', { pct: formatPercent(b.ratio) })}</span>
                  <span className="money">{b.limit - b.spent >= 0 ? t('budgets.left', { amount: formatMoney(b.limit - b.spent, { decimals: false }) }) : t('budgets.overBy', { amount: formatMoney(b.spent - b.limit, { decimals: false }) })}</span>
                </div>
              </motion.div>
            ))}
          </div>
        </div>

        <Card index={2} className="col-span-12 self-start lg:col-span-4">
          <CardHeader label={t('budgets.recurring')} title={t.rich('budgets.charges', { count: recurring.length, amount: <span className="money">{formatMoney(recurring.reduce((s, r) => s + r.amount, 0), { decimals: false })}</span> })} action={<IconRepeat size={16} className="text-fg-muted" />} />
          <ul className="-mx-1 space-y-0.5">
            {recurring.map((r, i) => (
              <motion.li key={r.payee} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 + i * 0.04 }} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-surface-hover/60">
                <CategoryMark color={catColor(r.group)} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] text-fg">{r.payee}</div>
                  <div className="flex items-center gap-1 text-[11px] text-fg-muted">
                    <IconCalendar size={11} /> {t('budgets.next', { date: formatDay(r.nextDate) })}
                  </div>
                </div>
                <span className="money tnum text-[13px] text-fg-subtle">{formatMoney(r.amount)}</span>
              </motion.li>
            ))}
          </ul>
        </Card>
      </div>
      )}
    </Page>
  )
}
