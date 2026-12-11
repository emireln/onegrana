/**
 * Offline responder for the browser preview (no Tauri, no keys). It answers
 * from the real aggregates so the chat UI can be exercised end to end.
 */
import { budgetStatus, detectRecurring, monthRange, monthlyFlow, paceInsight, spendByGroup, type LedgerIndex } from '../aggregates'
import { formatDay, formatMoney, formatMonth, formatPercent } from '../format'

const m = (c: number) => formatMoney(c, { decimals: false })

export function demoAnswer(idx: LedgerIndex, question: string, today = new Date()): string {
  const q = question.toLowerCase()
  if (/subscri|recurr|assinatura/.test(q)) {
    const rec = detectRecurring(idx, today)
    const total = rec.reduce((s, r) => s + r.amount, 0)
    return [
      `You have **${rec.length} recurring charges** adding up to about **${m(total)} a month**.`,
      '',
      '| Payee | Monthly | Next charge |',
      '|---|---:|---|',
      ...rec.map((r) => `| ${r.payee} | ${formatMoney(r.amount)} | ${formatDay(r.nextDate)} |`),
      '',
      `Rent and insurance make up most of it. The small digital ones (${rec.filter((r) => r.group?.id === 'cat-digital').map((r) => r.payee).join(', ')}) are easy to forget — worth a yearly review.`,
    ].join('\n')
  }
  if (/budget|orçamento|envelope/.test(q)) {
    const b = budgetStatus(idx, today)
    return [
      `Here's where your envelopes stand, with **${formatPercent(b[0]?.pace ?? 0)} of the month gone**:`,
      '',
      ...b.map((x) => `- **${x.category.name}** — ${m(x.spent)} of ${m(x.limit)} (${formatPercent(x.ratio)})${x.state === 'over' ? ' · over budget' : x.state === 'watch' ? ' · running ahead of pace' : ''}`),
      '',
      b.some((x) => x.state !== 'calm')
        ? `The ones flagged are spending faster than the calendar. Slowing them for the next week brings you back on pace.`
        : `Everything is tracking at or under pace. Nice and quiet.`,
    ].join('\n')
  }

  const [from, to] = monthRange(today)
  const flows = monthlyFlow(idx, 4, today)
  const groups = spendByGroup(idx, from, to).slice(0, 5)
  const pace = paceInsight(idx, today)
  const prev = flows[flows.length - 2]
  const mover = pace.topMover
  return [
    `### ${formatMonth(flows[flows.length - 1].month, 'long')}, so far`,
    '',
    `You've spent **${m(pace.spentSoFar)}** month-to-date — ${pace.delta > 0 ? `**${m(pace.delta)} more**` : `**${m(-pace.delta)} less**`} than you usually have by day ${today.getDate()}.`,
    '',
    '| Category | This month | Share |',
    '|---|---:|---:|',
    ...groups.map((g) => `| ${g.group.name} | ${m(g.amount)} | ${formatPercent(g.share)} |`),
    '',
    mover && mover.delta > 0
      ? `**What's off-pattern:** ${mover.group.name} is at ${m(mover.now)} against a typical ${m(mover.typical)} by now (+${m(mover.delta)}).`
      : `**Nothing unusual** stands out against your last three months.`,
    '',
    prev ? `Last month closed with ${m(prev.income)} in and ${m(prev.expense)} out — a net of **${m(prev.net)}**.` : '',
    '',
    `_Demo mode: this answer was computed locally. Add a key in Settings → AI providers and run the desktop app to talk to a real model._`,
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
