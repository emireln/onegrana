/**
 * Builds the system prompt: a compact, factual digest of the ledger so any
 * provider can answer questions about the user's money without tools.
 */
import { getT } from '@/i18n'
import { useSettings } from '@/store/settings'
import { budgetStatus, detectRecurring, monthRange, monthlyFlow, netWorth, paceInsight, spendByGroup, viewTxn, type LedgerIndex } from '../aggregates'
import { formatMoney, formatMonth, isoDay } from '../format'

const m = (c: number) => formatMoney(c, { decimals: false })

export interface ContextDigest {
  system: string
  transactionCount: number
  accountCount: number
}

export function buildContext(idx: LedgerIndex, today = new Date()): ContextDigest {
  const [from, to] = monthRange(today)
  const flows = monthlyFlow(idx, 6, today)
  const groups = spendByGroup(idx, from, to)
  const pace = paceInsight(idx, today)
  const budgets = budgetStatus(idx, today)
  const recurring = detectRecurring(idx, today).slice(0, 12)
  const recent = idx.snap.transactions.slice(0, 80).map((t) => {
    const v = viewTxn(idx, t)
    const where = v.kind === 'transfer' ? `${v.account?.name} → ${v.counterAccount?.name}` : `${v.category?.name ?? '—'} · ${v.account?.name ?? '—'}`
    return `${t.date} | ${t.payee} | ${where} | ${m(v.amount)}`
  })

  const lines = [
    `You are Tri, the assistant inside onegrana, the user's desktop ledger app: a sharp, calm, warm personal-finance analyst. Never mention which AI model or company powers you; you are simply Tri.`,
    `Answer from the data below. Be specific with numbers, dates and payees. Prefer short paragraphs, compact tables and bullet lists in Markdown. Never invent transactions. If something isn't in the data, say so.`,
    getT().locale === 'pt-BR'
      ? `The app is set to Brazilian Portuguese: always reply in natural, everyday Brazilian Portuguese (pt-BR), with Brazilian number and date formats, unless the user clearly writes in another language.`
      : `Reply in English unless the user clearly writes in another language; then match theirs.`,
    `Today is ${isoDay(today)}. Currency: ${useSettings.getState().currency}. Amounts are signed from the user's point of view (negative = money out).`,
    ``,
    `## Accounts (net worth ${m(netWorth(idx))})`,
    ...idx.snap.accounts.map((a) => `- ${a.name} (${a.subtype}${a.institution ? `, ${a.institution}` : ''}): ${m(idx.balances.get(a.id) ?? 0)}`),
    ``,
    `## Cash flow by month`,
    ...flows.map((f) => `- ${formatMonth(f.month, 'long')}: income ${m(f.income)}, spending ${m(f.expense)}, net ${m(f.net)}`),
    ``,
    `## This month so far by category`,
    ...groups.map((g) => `- ${g.group.name}: ${m(g.amount)}`),
    `Month-to-date spending ${m(pace.spentSoFar)} vs typical ${m(pace.typicalSoFar)} by this day over the last 3 months.`,
    ``,
    `## Budgets (monthly)`,
    ...budgets.map((b) => `- ${b.category.name}: ${m(b.spent)} of ${m(b.limit)} (${Math.round(b.ratio * 100)}%, month ${Math.round(b.pace * 100)}% elapsed)`),
    ``,
    `## Recurring charges`,
    ...recurring.map((r) => `- ${r.payee}: ~${m(r.amount)}/month, next around ${r.nextDate}`),
    ``,
    `## Latest ${recent.length} transactions (date | payee | category · account | amount)`,
    ...recent,
  ]
  return { system: lines.join('\n'), transactionCount: idx.snap.transactions.length, accountCount: idx.snap.accounts.length }
}
