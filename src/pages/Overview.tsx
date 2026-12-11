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
import { SprigAvatar } from '@/components/mascot'
import { Page } from '@/components/layout/Page'
import { TxnRow } from '@/features/transactions/TxnRow'
import { useLedgerIndex } from '@/store/ledger'
import { useAuth } from '@/store/auth'
import { useChat } from '@/store/chat'
import { useUi } from '@/store/ui'
import { balanceSeries, budgetStatus, catColor, dailySpend, monthlyFlow, monthRange, paceInsight, safeToSpend, spendByGroup, viewTxn } from '@/lib/aggregates'
import { addDays, formatMoney, formatPercent, greeting, isoDay } from '@/lib/format'
import { cn } from '@/lib/cn'

type Range = '30' | '90' | '180'

export function OverviewPage() {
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
      eyebrow={new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).format(today)}
      title={user ? `${greeting(today)}, ${user.displayName.split(' ')[0]}.` : `${greeting(today)}.`}
      actions={
        <>
          <Button variant="outline" size="sm" onClick={() => useUi.getState().setPalette(true)}>
            Search <Kbd className="ml-1">Ctrl K</Kbd>
          </Button>
          <Button size="sm" onClick={() => setNewTxn(true)}>
            <IconPlus size={15} /> New transaction
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-12 gap-4">
        {/* Net worth hero */}
        <Card index={0} className="col-span-12 xl:col-span-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="label-caps">Net worth</div>
              <Money cents={last} rolling decimals={false} className="mt-2 text-[44px] font-semibold tracking-[-0.035em] text-fg" />
              <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }} className="mt-2 flex items-center gap-2 text-[13px]">
                <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium', change >= 0 ? 'bg-accent-subtle text-accent-text' : 'bg-expense/12 text-expense')}>
                  {change >= 0 ? <IconTrendUp size={13} /> : <IconTrendDown size={13} />}
                  <span className="money tnum">{formatMoney(change, { signed: true, decimals: false })}</span>
                </span>
                <span className="text-fg-muted">
                  {formatPercent(first ? change / Math.abs(first) : 0, 1)} over the last {range} days
                </span>
              </motion.div>
            </div>
            <Segmented
              value={range}
              onChange={setRange}
              options={[
                { value: '30', label: '1M' },
                { value: '90', label: '3M' },
                { value: '180', label: '6M' },
              ]}
            />
          </div>
          <div className="mt-4 -mr-1">
            <AreaChart data={data.series} height={236} animationKey={range} />
          </div>
        </Card>

        {/* This month */}
        <Card index={1} className="col-span-12 flex flex-col md:col-span-6 xl:col-span-4">
          <CardHeader label="This month" />
          <div className="grid grid-cols-2 gap-4">
            <Stat label="Money in" cents={data.month.income} tone="accent" />
            <Stat label="Money out" cents={data.month.expense} />
          </div>
          <div className="mt-5 rounded-[16px] border border-line-muted bg-canvas/60 p-4">
            <div className="flex items-end justify-between gap-3">
              <div>
                <div className="label-caps">Safe to spend / day</div>
                <Money cents={data.safe.perDay} rolling decimals={false} delay={0.2} className="mt-2 text-[28px] font-semibold tracking-tight text-fg" />
                <div className="mt-1 text-xs text-fg-muted">
                  <span className="money">{formatMoney(data.safe.remaining, { decimals: false })}</span> left in budgets · {data.safe.daysLeft} days
                </div>
              </div>
              <Sparkline values={data.cumulative} width={104} height={44} color="var(--bt-fg-subtle)" delay={0.4} />
            </div>
          </div>
          <div className="mt-auto pt-4 text-xs text-fg-muted">
            Net so far <Money cents={data.month.net} signed decimals={false} className={cn('font-medium', data.month.net >= 0 ? 'text-accent-text' : 'text-expense')} />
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
            <SprigAvatar size={38} className="shrink-0" />
            <p className="min-w-0 flex-1 text-[14px] text-fg-subtle">
              {mover.delta > 0 ? (
                <>
                  <span className="font-medium text-fg">{mover.group.name}</span> is running <span className="money font-medium text-fg">{formatMoney(mover.delta, { decimals: false })}</span> ahead of your usual pace for day {today.getDate()}.{' '}
                  <span className="text-fg-muted">Overall you're {data.pace.delta >= 0 ? 'above' : 'below'} your 3-month average.</span>
                </>
              ) : (
                <>Spending is tracking at or below your usual pace across every category. Quiet month.</>
              )}
            </p>
            <span className="orbit shrink-0 rounded-full">
              <button
                onClick={() => ask('Do an X-ray of my month and point out what broke from my usual pattern.')}
                className="relative z-10 flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-canvas px-4 text-[13px] font-medium text-fg transition-colors hover:bg-surface"
              >
                X-ray this month <IconArrowUpRight size={14} />
              </button>
            </span>
          </motion.div>
        )}

        {/* Cash flow */}
        <Card index={2} className="col-span-12 xl:col-span-7">
          <CardHeader
            label="Cash flow"
            title="Six months in and out"
            action={
              <div className="flex items-center gap-3 font-mono text-[10.5px] text-fg-muted uppercase">
                <span className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-accent" /> In
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-fg-subtle opacity-60" /> Out
                </span>
              </div>
            }
          />
          <FlowBars data={data.flows} height={230} />
        </Card>

        {/* Spending donut */}
        <Card index={3} className="col-span-12 xl:col-span-5">
          <CardHeader label="Where it went" title="Spending this month" action={<Link to="/reports" className="text-xs text-fg-muted hover:text-fg">Reports →</Link>} />
          <Donut data={data.groups.map((g) => ({ id: g.group.id, label: g.group.name, value: g.amount, color: catColor(g.group) }))} />
        </Card>

        {/* Budgets */}
        <Card index={4} className="col-span-12 md:col-span-6 xl:col-span-4">
          <CardHeader label="Budgets" title={`${formatPercent(data.budgets[0]?.pace ?? 0)} of the month gone`} action={<Link to="/budgets" className="text-xs text-fg-muted hover:text-fg">All →</Link>} />
          <div className="space-y-4">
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
          <CardHeader label="Rhythm" title="Daily spending" />
          <Heatmap values={data.daily} weeks={18} today={today} />
        </Card>

        {/* Recent */}
        <Card index={6} className="col-span-12 xl:col-span-4">
          <CardHeader label="Latest" title="Recent activity" action={<Link to="/transactions" className="text-xs text-fg-muted hover:text-fg">All →</Link>} />
          <div className="-mx-2 -mb-2">
            {data.recent.map((v, i) => (
              <TxnRow key={v.t.id} v={v} index={i} compact />
            ))}
          </div>
        </Card>
      </div>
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
