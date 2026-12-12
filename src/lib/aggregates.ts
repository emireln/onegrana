/**
 * Read models over the ledger. Sign conventions (double-entry):
 *   account posting  +  → money into the account (or a liability shrinking)
 *   expense posting  +  → money spent in that category
 *   income posting   −  → money earned
 */
import type { Account, Category, Snapshot, Transaction } from './types'
import { addDays, addMonths, daysInMonth, isoDay, monthKey, parseDay } from './format'

export interface LedgerIndex {
  snap: Snapshot
  accounts: Map<string, Account>
  categories: Map<string, Category>
  /** Category id → its top-level group */
  group: Map<string, Category>
  balances: Map<string, number>
}

export function buildIndex(snap: Snapshot): LedgerIndex {
  const accounts = new Map(snap.accounts.map((a) => [a.id, a]))
  const categories = new Map(snap.categories.map((c) => [c.id, c]))
  const group = new Map<string, Category>()
  for (const c of snap.categories) {
    let top = c
    while (top.parentId && categories.has(top.parentId)) top = categories.get(top.parentId)!
    group.set(c.id, top)
  }
  const balances = new Map(snap.accounts.map((a) => [a.id, a.openingBalance]))
  for (const t of snap.transactions)
    for (const p of t.postings) if (p.accountId) balances.set(p.accountId, (balances.get(p.accountId) ?? 0) + p.amount)
  return { snap, accounts, categories, group, balances }
}

export const catColor = (c?: Category | null) => `var(--cat-${c?.color ?? 'other'})`

// ── Transaction view model ──────────────────────────────────────────────

export type TxnKind = 'expense' | 'income' | 'transfer' | 'adjustment'

export interface TxnView {
  t: Transaction
  kind: TxnKind
  /** Signed from the user's point of view: negative = money out */
  amount: number
  account: Account | null
  counterAccount: Account | null
  category: Category | null
  group: Category | null
}

export function viewTxn(idx: LedgerIndex, t: Transaction): TxnView {
  const acc = t.postings.filter((p) => p.accountId)
  const cat = t.postings.find((p) => p.categoryId)
  const category = cat ? idx.categories.get(cat.categoryId!) ?? null : null
  const group = category ? idx.group.get(category.id) ?? null : null
  if (!cat && acc.length >= 2) {
    const from = acc.find((p) => p.amount < 0) ?? acc[0]
    const to = acc.find((p) => p.amount > 0) ?? acc[1]
    return { t, kind: 'transfer', amount: -Math.abs(from.amount), account: idx.accounts.get(from.accountId!) ?? null, counterAccount: idx.accounts.get(to.accountId!) ?? null, category: null, group: null }
  }
  const amount = acc.reduce((s, p) => s + p.amount, 0)
  const kind: TxnKind = category?.kind === 'income' ? 'income' : category?.kind === 'adjustment' ? 'adjustment' : 'expense'
  return { t, kind, amount, account: acc[0] ? idx.accounts.get(acc[0].accountId!) ?? null : null, counterAccount: null, category, group }
}

// ── Cash flow ───────────────────────────────────────────────────────────

export interface MonthFlow {
  month: string
  income: number
  expense: number
  net: number
}

export function monthlyFlow(idx: LedgerIndex, months = 6, today = new Date()): MonthFlow[] {
  const keys = Array.from({ length: months }, (_, i) => monthKey(addMonths(today, i - months + 1)))
  const rows = new Map(keys.map((k) => [k, { month: k, income: 0, expense: 0, net: 0 }]))
  for (const t of idx.snap.transactions) {
    const row = rows.get(monthKey(t.date))
    if (!row) continue
    for (const p of t.postings) {
      if (!p.categoryId) continue
      const kind = idx.categories.get(p.categoryId)?.kind
      if (kind === 'income') row.income -= p.amount
      else if (kind === 'expense') row.expense += p.amount
    }
  }
  for (const r of rows.values()) r.net = r.income - r.expense
  return keys.map((k) => rows.get(k)!)
}

export interface GroupSpend {
  group: Category
  amount: number
  share: number
}

export function spendByGroup(idx: LedgerIndex, from: string, to: string): GroupSpend[] {
  const totals = new Map<string, number>()
  for (const t of idx.snap.transactions) {
    if (t.date < from || t.date > to) continue
    for (const p of t.postings) {
      if (!p.categoryId) continue
      const g = idx.group.get(p.categoryId)
      if (g?.kind !== 'expense') continue
      totals.set(g.id, (totals.get(g.id) ?? 0) + p.amount)
    }
  }
  const positive = [...totals.entries()].filter(([, v]) => v > 0)
  const total = positive.reduce((a, [, b]) => a + b, 0) || 1
  return positive
    .map(([id, amount]) => ({ group: idx.categories.get(id)!, amount, share: amount / total }))
    .sort((a, b) => b.amount - a.amount)
}

export function incomeBySource(idx: LedgerIndex, from: string, to: string) {
  const totals = new Map<string, number>()
  for (const t of idx.snap.transactions) {
    if (t.date < from || t.date > to) continue
    for (const p of t.postings) {
      const c = p.categoryId ? idx.categories.get(p.categoryId) : null
      if (c?.kind === 'income') totals.set(c.id, (totals.get(c.id) ?? 0) - p.amount)
    }
  }
  return [...totals.entries()].filter(([, v]) => v > 0).map(([id, amount]) => ({ category: idx.categories.get(id)!, amount })).sort((a, b) => b.amount - a.amount)
}

export function monthRange(d = new Date()): [string, string] {
  return [isoDay(new Date(d.getFullYear(), d.getMonth(), 1)), isoDay(new Date(d.getFullYear(), d.getMonth(), daysInMonth(d)))]
}

// ── Net worth ───────────────────────────────────────────────────────────

export interface Point {
  date: string
  value: number
}

export function netWorth(idx: LedgerIndex, accountIds?: string[]): number {
  let total = 0
  for (const [id, bal] of idx.balances) if (!accountIds || accountIds.includes(id)) total += bal
  return total
}

/** Daily balance series, walked backwards from today's balances. */
export function balanceSeries(idx: LedgerIndex, days: number, accountIds?: string[], today = new Date()): Point[] {
  const include = (id: string) => !accountIds || accountIds.includes(id)
  const todayIso = isoDay(today)
  const deltas = new Map<string, number>()
  let futureDelta = 0
  for (const t of idx.snap.transactions)
    for (const p of t.postings) {
      if (!p.accountId || !include(p.accountId)) continue
      if (t.date > todayIso) futureDelta += p.amount
      else deltas.set(t.date, (deltas.get(t.date) ?? 0) + p.amount)
    }
  let value = netWorth(idx, accountIds) - futureDelta
  const out: Point[] = []
  for (let i = 0; i < days; i++) {
    const date = isoDay(addDays(today, -i))
    out.push({ date, value })
    value -= deltas.get(date) ?? 0
  }
  return out.reverse()
}

// ── Daily spend (heatmap) ───────────────────────────────────────────────

export function dailySpend(idx: LedgerIndex, from: string, to: string): Map<string, number> {
  const out = new Map<string, number>()
  for (const t of idx.snap.transactions) {
    if (t.date < from || t.date > to) continue
    for (const p of t.postings) {
      if (!p.categoryId || idx.categories.get(p.categoryId)?.kind !== 'expense') continue
      out.set(t.date, (out.get(t.date) ?? 0) + p.amount)
    }
  }
  return out
}

// ── Budgets ─────────────────────────────────────────────────────────────

export interface BudgetView {
  category: Category
  limit: number
  spent: number
  ratio: number
  /** Where spending "should" be today if spread evenly across the month */
  pace: number
  state: 'calm' | 'watch' | 'over'
}

export function budgetStatus(idx: LedgerIndex, today = new Date()): BudgetView[] {
  const [from, to] = monthRange(today)
  const spentByGroup = new Map(spendByGroup(idx, from, to).map((g) => [g.group.id, g.amount]))
  const pace = today.getDate() / daysInMonth(today)
  return idx.snap.budgets
    .filter((b) => b.monthlyLimit > 0 && idx.categories.has(b.categoryId))
    .map((b) => {
      const category = idx.categories.get(b.categoryId)!
      const spent = spentByGroup.get(b.categoryId) ?? 0
      const ratio = spent / b.monthlyLimit
      const state: BudgetView['state'] = ratio > 1 ? 'over' : ratio > pace * 1.12 ? 'watch' : 'calm'
      return { category, limit: b.monthlyLimit, spent, ratio, pace, state }
    })
    .sort((a, b) => b.ratio - a.ratio)
}

/** Money left to spend per remaining day, after budgets already committed. */
export function safeToSpend(idx: LedgerIndex, today = new Date()) {
  const budgets = budgetStatus(idx, today)
  const remaining = budgets.reduce((s, b) => s + Math.max(0, b.limit - b.spent), 0)
  const daysLeft = daysInMonth(today) - today.getDate() + 1
  return { remaining, daysLeft, perDay: Math.floor(remaining / daysLeft) }
}

// ── Recurring / subscriptions ───────────────────────────────────────────

export interface Recurring {
  payee: string
  amount: number
  group: Category | null
  months: number
  lastDate: string
  nextDate: string
}

export function detectRecurring(idx: LedgerIndex, today = new Date()): Recurring[] {
  const byPayee = new Map<string, TxnView[]>()
  for (const t of idx.snap.transactions) {
    const v = viewTxn(idx, t)
    if (v.kind !== 'expense') continue
    const list = byPayee.get(t.payee) ?? []
    list.push(v)
    byPayee.set(t.payee, list)
  }
  const out: Recurring[] = []
  for (const [payee, list] of byPayee) {
    // A subscription: once a month, on roughly the same day, for a similar amount.
    const months = new Set(list.map((v) => monthKey(v.t.date)))
    if (months.size < 3 || list.length !== months.size) continue
    const amounts = list.map((v) => -v.amount)
    const avg = amounts.reduce((a, b) => a + b, 0) / amounts.length
    if (avg <= 0 || !amounts.every((a) => a > 0 && Math.abs(a - avg) / avg < 0.3)) continue
    const days = list.map((v) => parseDay(v.t.date).getDate())
    if (Math.max(...days) - Math.min(...days) > 4) continue
    const last = list[0].t.date
    const lastD = parseDay(last)
    const clampMonth = (year: number, month: number, day: number) => new Date(year, month, Math.min(day, daysInMonth(new Date(year, month, 1))))
    let next = clampMonth(lastD.getFullYear(), lastD.getMonth() + 1, lastD.getDate())
    if (next < today) next = clampMonth(today.getFullYear(), today.getMonth() + 1, lastD.getDate())
    out.push({ payee, amount: Math.round(avg), group: list[0].group, months: months.size, lastDate: last, nextDate: isoDay(next) })
  }
  return out.sort((a, b) => a.nextDate.localeCompare(b.nextDate))
}

// ── Pace insight ────────────────────────────────────────────────────────

export interface PaceInsight {
  spentSoFar: number
  typicalSoFar: number
  delta: number
  topMover: { group: Category; delta: number; now: number; typical: number } | null
}

/** Compare month-to-date spend with the same window over the previous 3 months. */
export function paceInsight(idx: LedgerIndex, today = new Date()): PaceInsight {
  const day = today.getDate()
  const window = (offset: number) => {
    const m = addMonths(today, -offset)
    const from = isoDay(m)
    const to = isoDay(new Date(m.getFullYear(), m.getMonth(), Math.min(day, daysInMonth(m))))
    return spendByGroup(idx, from, to)
  }
  const now = window(0)
  const past = [1, 2, 3].map(window)
  const sum = (rows: GroupSpend[]) => rows.reduce((s, r) => s + r.amount, 0)
  const spentSoFar = sum(now)
  const typicalSoFar = Math.round(past.reduce((s, r) => s + sum(r), 0) / past.length)

  let topMover: PaceInsight['topMover'] = null
  for (const row of now) {
    const typical = Math.round(past.reduce((s, rows) => s + (rows.find((r) => r.group.id === row.group.id)?.amount ?? 0), 0) / past.length)
    const delta = row.amount - typical
    if (!topMover || delta > topMover.delta) topMover = { group: row.group, delta, now: row.amount, typical }
  }
  return { spentSoFar, typicalSoFar, delta: spentSoFar - typicalSoFar, topMover }
}
