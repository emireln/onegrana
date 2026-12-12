import { EmptyState } from '@/components/ui/EmptyState'
import { useT } from '@/i18n'
import { motion } from 'motion/react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Card, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Money } from '@/components/ui/AnimatedNumber'
import { Segmented, Kbd } from '@/components/ui/Controls'
import { AreaChart } from '@/components/charts/AreaChart'
import { FlowBars } from '@/components/charts/FlowBars'
import { Donut } from '@/components/charts/Donut'
import { Heatmap } from '@/components/charts/Heatmap'
import { Meter, Sparkline } from '@/components/charts/Mini'
import { IconArrowUpRight, IconPlus, IconTrendDown, IconTrendUp } from '@/components/icons'
import { TriAvatar } from '@/components/mascot'
import { Page } from '@/components/layout/Page'
import { TxnRow } from '@/features/transactions/TxnRow'
import { useLedgerIndex } from '@/store/ledger'
import { useAuth } from '@/store/auth'
import { useChat } from '@/store/chat'
import { useUi } from '@/store/ui'
import { balanceSeries, budgetStatus, catColor, dailySpend, monthlyFlow, monthRange, paceInsight, safeToSpend, spendByGroup, viewTxn } from '@/lib/aggregates'
import { addDays, daysInMonth, formatMoney, formatPercent, greeting, isoDay, formatDate, capitalize } from '@/lib/format'
import { cn } from '@/lib/cn'

type Range = '30' | '90' | '180'

export function OverviewPage() {
  const t = useT()
  const user = useAuth((s) => s.user)
  const idx = useLedgerIndex()!
  const navigate = useNavigate()
  const setNewTxn = useUi((s) => s.setNewTransaction)
  const [range, setRange] = useState<Range>('90')
  const today = useMemo(() => new Date(), [])

  const data = useMemo(() => {
    const series = balanceSeries(idx, Number(range), undefined, today)
    const [from, to] = monthRange(today)
    const flows = monthlyFlow(idx, 6, today)
    const month = flows[flows.length - 1]
    const groups = spendByGroup(idx, from, to)
    const daily = dailySpend(idx, isoDay(addDays(today, -7 * 18)), isoDay(today))
    const cumulative: number[] = []
    let run = 0
    for (let d = 1; d <= today.getDate(); d++) {
      run += daily.get(isoDay(new Date(today.getFullYear(), today.getMonth(), d))) ?? 0
      cumulative.push(run)
    }
    return {
      series,
      flows,
      month,
      groups,
      daily,
      cumulative,
      budgets: budgetStatus(idx, today),
      safe: safeToSpend(idx, today),
      pace: paceInsight(idx, today),
      recent: idx.snap.transactions.slice(0, 6).map((t) => viewTxn(idx, t)),
    }
  }, [idx, range, today])

  const first = data.series[0]?.value ?? 0
  const last = data.series[data.series.length - 1]?.value ?? 0
  const change = last - first
  const mover = data.pace.topMover

  const ask = (prompt: string) => {
    useChat.getState().open(null)
    navigate('/assistant')
    void useChat.getState().send(prompt)
  }

  return (
    <Page
      eyebrow={capitalize(formatDate(today, { weekday: 'long', month: 'long', day: 'numeric' }))}
      title={user ? `${greeting(today)}, ${user.displayName.split(' ')[0]}.` : `${greeting(today)}.`}
      actions={
        <>
          <Button variant="outline" size="sm" onClick={() => useUi.getState().setPalette(true)}>
            {t('common.search')} <Kbd className="ml-1">Ctrl K</Kbd>
          </Button>
          <Button size="sm" onClick={() => setNewTxn(true)}>
            <IconPlus size={15} /> {t('overview.newTxn')}
          </Button>
        </>
      }
    >
      {!idx.snap.accounts.length && !idx.snap.transactions.length ? (
        <EmptyState
          className="py-24"
          title={t('empty.firstAccount')}
          action={
            <Button onClick={() => useUi.getState().setAccountDialog('new')}>
              <IconPlus size={15} /> {t('account.add')}
            </Button>
          }
        />
      ) : (
      <div className="grid grid-cols-12 gap-4">
        {/* Net worth hero */}
        <Card index={0} className="col-span-12 xl:col-span-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="label-caps">{t('common.netWorth')}</div>
              <Money cents={last} rolling decimals={false} className="mt-2 text-[44px] font-semibold tracking-[-0.035em] text-fg" />
              <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }} className="mt-2 flex items-center gap-2 text-[13px]">
                <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium', change >= 0 ? 'bg-accent-subtle text-accent-text' : 'bg-expense/12 text-expense')}>
                  {change >= 0 ? <IconTrendUp size={13} /> : <IconTrendDown size={13} />}
                  <span className="money tnum">{formatMoney(change, { signed: true, decimals: false })}</span>
                </span>
                <span className="text-fg-muted">
                  {t('overview.overRange', { pct: formatPercent(first ? change / Math.abs(first) : 0, 1), days: Number(range) })}
                </span>
              </motion.div>
            </div>
            <Segmented
              value={range}
              onChange={setRange}
              options={[
                { value: '30', label: t('range.1m') },
                { value: '90', label: t('range.3m') },
                { value: '180', label: t('range.6m') },
              ]}
            />
          </div>
          <div className="mt-4 -mr-1">
            <AreaChart data={data.series} height={236} animationKey={range} />
          </div>
        </Card>

        {/* This month */}
        <Card index={1} className="col-span-12 flex flex-col md:col-span-6 xl:col-span-4">
          <CardHeader label={t('overview.thisMonth')} />
          <div className="grid grid-cols-2 gap-4">
            <Stat label={t('common.moneyIn')} cents={data.month.income} tone="accent" />
            <Stat label={t('common.moneyOut')} cents={data.month.expense} />
          </div>
          <div className="mt-5 rounded-[16px] border border-line-muted bg-canvas/60 p-4">
            <div className="flex items-end justify-between gap-3">
              <div>
                <div className="label-caps">{t('overview.safePerDay')}</div>
                <Money cents={data.safe.perDay} rolling decimals={false} delay={0.2} className="mt-2 text-[28px] font-semibold tracking-tight text-fg" />
                <div className="mt-1 text-xs text-fg-muted">
                  {t.rich('overview.leftInBudgets', { amount: <span className="money">{formatMoney(data.safe.remaining, { decimals: false })}</span>, count: data.safe.daysLeft })}
                </div>
              </div>
              <Sparkline values={data.cumulative} width={104} height={44} color="var(--bt-fg-subtle)" delay={0.4} />
            </div>
          </div>
          <div className="mt-auto pt-4 text-xs text-fg-muted">
            {t('overview.netSoFar')} <Money cents={data.month.net} signed decimals={false} className={cn('font-medium', data.month.net >= 0 ? 'text-accent-text' : 'text-expense')} />
          </div>
        </Card>

        {/* Pace insight */}
        {mover && (
          <motion.div
            initial={{ opacity: 0, y: 10, filter: 'blur(6px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            transition={{ delay: 0.2, duration: 0.5 }}
            className="col-span-12 flex items-center gap-4 rounded-card border border-line-muted bg-surface/70 py-3.5 pr-3.5 pl-5 md:col-span-6 xl:col-span-12"
          >
            <TriAvatar size={38} className="shrink-0" />
            <p className="min-w-0 flex-1 text-[14px] text-fg-subtle">
              {mover.delta > 0 ? (
                <>
                  {t.rich('overview.moverAhead', {
                    category: <span className="font-medium text-fg">{mover.group.name}</span>,
                    amount: <span className="money font-medium text-fg">{formatMoney(mover.delta, { decimals: false })}</span>,
                    day: today.getDate(),
                  })}{' '}
                  <span className="text-fg-muted">{data.pace.delta >= 0 ? t('overview.overallAbove') : t('overview.overallBelow')}</span>
                </>
              ) : (
                <>{t('overview.quiet')}</>
              )}
            </p>
            <span className="orbit shrink-0 rounded-full">
              <button
                onClick={() => ask(t('overview.xrayPrompt'))}
                className="relative z-10 flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-canvas px-4 text-[13px] font-medium text-fg transition-colors hover:bg-surface"
              >
                {t('overview.xray')} <IconArrowUpRight size={14} />
              </button>
            </span>
          </motion.div>
        )}

        {/* Cash flow */}
        <Card index={2} className="col-span-12 xl:col-span-7">
          <CardHeader
            label={t('overview.cashFlow')}
            title={t('overview.cashFlowTitle')}
            action={
              <div className="flex items-center gap-3 font-mono text-[10.5px] text-fg-muted uppercase">
                <span className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-accent" /> {t('common.in')}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-fg-subtle opacity-60" /> {t('common.out')}
                </span>
              </div>
            }
          />
          <FlowBars data={data.flows} height={230} />
        </Card>

        {/* Spending donut */}
        <Card index={3} className="col-span-12 xl:col-span-5">
          <CardHeader label={t('overview.whereItWent')} title={t('overview.spendingThisMonth')} action={<Link to="/reports" className="text-xs text-fg-muted hover:text-fg">{t('overview.reportsLink')}</Link>} />
          {data.groups.length ? <Donut centerLabel={t('chart.spent')} data={data.groups.map((g) => ({ id: g.group.id, label: g.group.name, value: g.amount, color: catColor(g.group) }))} /> : <p className="py-16 text-center text-sm text-fg-muted">{t('empty.transactions')}</p>}
        </Card>

        {/* Budgets */}
        <Card index={4} className="col-span-12 md:col-span-6 xl:col-span-4">
          <CardHeader label={t('nav.budgets')} title={t('overview.monthGone', { pct: formatPercent(data.budgets[0]?.pace ?? today.getDate() / daysInMonth(today)) })} action={<Link to="/budgets" className="text-xs text-fg-muted hover:text-fg">{t('common.allArrow')}</Link>} />
          <div className="space-y-4">
            {!data.budgets.length && (
              <div className="flex justify-center py-8">
                <Button variant="outline" size="sm" onClick={() => useUi.getState().setBudgetDialog(true)}>
                  {t('budgets.set')}
                </Button>
              </div>
            )}
            {data.budgets.slice(0, 5).map((b, i) => (
              <div key={b.category.id}>
                <div className="mb-1.5 flex items-baseline justify-between text-[13px]">
                  <span className="text-fg-subtle">{b.category.name}</span>
                  <span className="text-xs text-fg-muted">
                    <span className={cn('money tnum', b.state === 'over' ? 'text-expense' : b.state === 'watch' ? 'text-warning' : 'text-fg')}>{formatMoney(b.spent, { decimals: false })}</span>
                    <span className="money"> / {formatMoney(b.limit, { decimals: false })}</span>
                  </span>
                </div>
                <Meter ratio={b.ratio} pace={b.pace} state={b.state} delay={0.3 + i * 0.08} />
              </div>
            ))}
          </div>
        </Card>

        {/* Heatmap */}
        <Card index={5} className="col-span-12 md:col-span-6 xl:col-span-4">
          <CardHeader label={t('overview.rhythm')} title={t('overview.dailySpending')} />
          <Heatmap values={data.daily} weeks={18} today={today} />
        </Card>

        {/* Recent */}
        <Card index={6} className="col-span-12 xl:col-span-4">
          <CardHeader label={t('overview.latest')} title={t('overview.recent')} action={<Link to="/transactions" className="text-xs text-fg-muted hover:text-fg">{t('common.allArrow')}</Link>} />
          <div className="-mx-2 -mb-2">
            {!data.recent.length && <p className="py-10 text-center text-sm text-fg-muted">{t('empty.transactions')}</p>}
            {data.recent.map((v, i) => (
              <TxnRow key={v.t.id} v={v} index={i} compact />
            ))}
          </div>
        </Card>
      </div>
      )}
    </Page>
  )
}

function Stat({ label, cents, tone }: { label: string; cents: number; tone?: 'accent' }) {
  return (
    <div>
      <div className="text-xs text-fg-muted">{label}</div>
      <Money cents={cents} decimals={false} rolling delay={0.15} className={cn('mt-1.5 text-[22px] font-semibold tracking-tight', tone === 'accent' ? 'text-accent-text' : 'text-fg')} />
    </div>
  )
}
