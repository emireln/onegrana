/**
 * Offline responder for the browser preview (no Tauri, no keys). It answers
 * from the real aggregates so the chat UI can be exercised end to end.
 */
import { budgetStatus, detectRecurring, monthRange, monthlyFlow, paceInsight, spendByGroup, type LedgerIndex } from '../aggregates'
import { getT } from '@/i18n'
import { daysInMonth, formatDay, formatMoney, formatMonth, formatPercent } from '../format'

const m = (c: number) => formatMoney(c, { decimals: false })

export function demoAnswer(idx: LedgerIndex, question: string, today = new Date()): string {
  const t = getT()
  const q = question.toLowerCase()
  if (/subscri|recurr|assinatura|recorrent/.test(q)) {
    const rec = detectRecurring(idx, today)
    const total = rec.reduce((s, r) => s + r.amount, 0)
    const digital = rec.filter((r) => r.group?.id === 'cat-digital').map((r) => r.payee).join(', ')
    return [
      t('demo.recurring', { count: rec.length, total: m(total) }),
      ...(rec.length
        ? ['', t('demo.recurringHead'), '|---|---:|---|', ...rec.map((r) => `| ${r.payee} | ${formatMoney(r.amount)} | ${formatDay(r.nextDate)} |`)]
        : []),
      ...(digital ? ['', t('demo.recurringNote', { list: digital })] : []),
    ].join('\n')
  }
  if (/budget|orçamento|orcamento|envelope/.test(q)) {
    const b = budgetStatus(idx, today)
    const pace = b[0]?.pace ?? today.getDate() / daysInMonth(today)
    return [
      t('demo.budgetsIntro', { pct: formatPercent(pace) }),
      '',
      ...b.map(
        (x) =>
          t('demo.budgetLine', { name: x.category.name, spent: m(x.spent), limit: m(x.limit), pct: formatPercent(x.ratio) }) +
          (x.state === 'over' ? t('demo.overBudget') : x.state === 'watch' ? t('demo.aheadPace') : ''),
      ),
      '',
      b.some((x) => x.state !== 'calm') ? t('demo.flagged') : t('demo.allCalm'),
    ].join('\n')
  }

  const [from, to] = monthRange(today)
  const flows = monthlyFlow(idx, 4, today)
  const groups = spendByGroup(idx, from, to).slice(0, 5)
  const pace = paceInsight(idx, today)
  const prev = flows[flows.length - 2]
  const mover = pace.topMover
  return [
    t('demo.soFar', { month: formatMonth(flows[flows.length - 1].month, 'long') }),
    '',
    t('demo.spent', {
      spent: m(pace.spentSoFar),
      delta: pace.delta > 0 ? t('demo.more', { amount: m(pace.delta) }) : t('demo.less', { amount: m(-pace.delta) }),
      day: today.getDate(),
    }),
    '',
    t('demo.categoryHead'),
    '|---|---:|---:|',
    ...groups.map((g) => `| ${g.group.name} | ${m(g.amount)} | ${formatPercent(g.share)} |`),
    '',
    mover && mover.delta > 0
      ? t('demo.offPattern', { category: mover.group.name, now: m(mover.now), typical: m(mover.typical), delta: m(mover.delta) })
      : t('demo.nothing'),
    '',
    prev ? t('demo.lastMonth', { income: m(prev.income), expense: m(prev.expense), net: m(prev.net) }) : '',
    '',
    t('demo.footer'),
  ].join('\n')
}

/** Streams text in small, slightly irregular chunks like a real model. */
export async function streamDemo(text: string, onDelta: (t: string) => void, signal: { stopped: boolean }) {
  const tokens = text.match(/\S+\s*|\s+/g) ?? []
  await new Promise((r) => setTimeout(r, 650))
  for (let i = 0; i < tokens.length; ) {
    if (signal.stopped) return
    const n = 1 + Math.floor(Math.random() * 3)
    onDelta(tokens.slice(i, i + n).join(''))
    i += n
    await new Promise((r) => setTimeout(r, 18 + Math.random() * 40))
  }
}
