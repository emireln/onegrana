import { EmptyState } from '@/components/ui/EmptyState'
import { useT } from '@/i18n'
import { motion } from 'motion/react'
import { useMemo, useState } from 'react'
import { Page } from '@/components/layout/Page'
import { Card, CardHeader } from '@/components/ui/Card'
import { Money } from '@/components/ui/AnimatedNumber'
import { Segmented } from '@/components/ui/Controls'
import { Sankey, type FlowLink, type FlowNode } from '@/components/charts/Sankey'
import { FlowBars } from '@/components/charts/FlowBars'
import { useLedgerIndex } from '@/store/ledger'
import { catColor, incomeBySource, monthlyFlow, spendByGroup, viewTxn } from '@/lib/aggregates'
import { addMonths, formatMoney, formatPercent, isoDay } from '@/lib/format'
import { EASE } from '@/lib/cn'

type Range = '1' | '3' | '6'

export function ReportsPage() {
  const t = useT()
  const idx = useLedgerIndex()!
  const [range, setRange] = useState<Range>('1')
  const today = useMemo(() => new Date(), [])

  const report = useMemo(() => {
    const months = Number(range)
    const from = isoDay(addMonths(today, -(months - 1)))
    const to = isoDay(today)
    const income = incomeBySource(idx, from, to)
    const spend = spendByGroup(idx, from, to)
    const totalIn = income.reduce((s, i) => s + i.amount, 0)
    const totalOut = spend.reduce((s, g) => s + g.amount, 0)
    const saved = Math.max(0, totalIn - totalOut)

    const nodes: FlowNode[] = [
      ...income.map((i) => ({ id: i.category.id, label: i.category.name, color: 'var(--bt-accent)' })),
      { id: 'budget', label: t('common.income'), color: 'var(--bt-fg-subtle)' },
      ...spend.map((g) => ({ id: g.group.id, label: g.group.name, color: catColor(g.group) })),
      ...(saved > 0 ? [{ id: 'saved', label: t('reports.kept'), color: 'var(--bt-accent)' }] : []),
    ]
    const links: FlowLink[] = [
      ...income.map((i) => ({ source: i.category.id, target: 'budget', value: i.amount })),
      ...spend.map((g) => ({ source: 'budget', target: g.group.id, value: g.amount })),
      ...(saved > 0 ? [{ source: 'budget', target: 'saved', value: saved }] : []),
    ]
    // Overspending months: the deficit flows in from savings.
    if (totalOut > totalIn) {
      nodes.unshift({ id: 'drawdown', label: t('reports.fromSavings'), color: 'var(--bt-warning)' })
      links.unshift({ source: 'drawdown', target: 'budget', value: totalOut - totalIn })
    }

    const payees = new Map<string, number>()
    for (const t of idx.snap.transactions) {
      if (t.date < from || t.date > to) continue
      const v = viewTxn(idx, t)
      if (v.kind === 'expense') payees.set(t.payee, (payees.get(t.payee) ?? 0) - v.amount)
    }
    const topPayees = [...payees.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
    return { nodes, links, totalIn, totalOut, saved, topPayees, flows: monthlyFlow(idx, 12, today) }
  }, [idx, range, today, t])

  const savingsRate = report.totalIn ? (report.totalIn - report.totalOut) / report.totalIn : 0
  const maxPayee = report.topPayees[0]?.[1] ?? 1

  return (
    <Page
      title={t('reports.title')}
      actions={
        <Segmented
          value={range}
          onChange={setRange}
          size="md"
          options={[
            { value: '1', label: t('reports.thisMonth') },
            { value: '3', label: t('reports.months3') },
            { value: '6', label: t('reports.months6') },
          ]}
        />
      }
    >
      {!report.totalIn && !report.totalOut ? (
        <EmptyState className="py-24" title={t('empty.reports')} />
      ) : (
      <div className="grid grid-cols-12 gap-4">
        <Card className="col-span-12">
          <div className="mb-6 flex flex-wrap gap-10">
            <Kpi label={t('common.moneyIn')} cents={report.totalIn} tone="text-accent-text" />
            <Kpi label={t('common.moneyOut')} cents={report.totalOut} tone="text-fg" />
            <div>
              <div className="label-caps">{t('reports.savingsRate')}</div>
              <div className="mt-2 text-[26px] font-semibold tracking-tight text-fg tnum">{formatPercent(savingsRate, 1)}</div>
            </div>
          </div>
          <Sankey nodes={report.nodes} links={report.links} height={380} />
        </Card>

        <Card index={1} className="col-span-12 xl:col-span-7">
          <CardHeader label={t('reports.trend')} title={t('reports.trendTitle')} />
          <FlowBars data={report.flows} height={240} />
        </Card>

        <Card index={2} className="col-span-12 xl:col-span-5">
          <CardHeader label={t('reports.topPayees')} title={t('reports.topPayeesTitle')} />
          <ul className="space-y-3">
            {report.topPayees.map(([payee, amount], i) => (
              <li key={payee}>
                <div className="mb-1 flex justify-between text-[13px]">
                  <span className="text-fg-subtle">{payee}</span>
                  <span className="money tnum text-fg">{formatMoney(amount, { decimals: false })}</span>
                </div>
                <div className="h-1 overflow-hidden rounded-full bg-surface-hover">
                  <motion.div className="h-full rounded-full bg-fg-subtle" initial={{ width: 0 }} animate={{ width: `${(amount / maxPayee) * 100}%` }} transition={{ duration: 0.8, delay: 0.3 + i * 0.05, ease: EASE }} />
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      )}
    </Page>
  )
}

function Kpi({ label, cents, tone }: { label: string; cents: number; tone: string }) {
  return (
    <div>
      <div className="label-caps">{label}</div>
      <Money cents={cents} rolling decimals={false} className={`mt-2 text-[26px] font-semibold tracking-tight ${tone}`} />
    </div>
  )
}
