/**
 * Deterministic demo ledger: ~7 months of realistic activity ending today,
 * so every chart has something to say on first launch.
 */
import type { Account, Budget, Category, Snapshot, Transaction } from './types'
import { addMonths, daysInMonth, isoDay } from './format'

function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const cents = (n: number) => Math.round(n * 100)

const ACCOUNTS: Account[] = [
  { id: 'acc-checking', name: 'Everyday Checking', kind: 'asset', subtype: 'checking', currency: 'USD', institution: 'Northwind Bank', color: null, openingBalance: cents(5_420), archived: false, sort: 0 },
  { id: 'acc-savings', name: 'High-Yield Savings', kind: 'asset', subtype: 'savings', currency: 'USD', institution: 'Northwind Bank', color: null, openingBalance: cents(18_300), archived: false, sort: 1 },
  { id: 'acc-brokerage', name: 'Index Portfolio', kind: 'asset', subtype: 'investment', currency: 'USD', institution: 'Harbor Invest', color: null, openingBalance: cents(41_800), archived: false, sort: 2 },
  { id: 'acc-cash', name: 'Wallet', kind: 'asset', subtype: 'cash', currency: 'USD', institution: null, color: null, openingBalance: cents(140), archived: false, sort: 3 },
  { id: 'acc-card', name: 'Everyday Card', kind: 'liability', subtype: 'credit', currency: 'USD', institution: 'Northwind Bank', color: null, openingBalance: cents(-1_180), archived: false, sort: 4 },
  { id: 'acc-loan', name: 'Car Loan', kind: 'liability', subtype: 'loan', currency: 'USD', institution: 'Mesa Credit Union', color: null, openingBalance: cents(-14_600), archived: false, sort: 5 },
]

type CatDef = [id: string, name: string, kind: Category['kind'], color: string, children?: [string, string][]]

const CATEGORY_TREE: CatDef[] = [
  ['income', 'Income', 'income', 'income', [['salary', 'Salary'], ['freelance', 'Freelance'], ['interest', 'Interest']]],
  ['housing', 'Housing', 'expense', 'housing', [['rent', 'Rent'], ['utilities', 'Utilities'], ['internet', 'Internet']]],
  ['food', 'Food', 'expense', 'food', [['groceries', 'Groceries'], ['restaurants', 'Restaurants'], ['coffee', 'Coffee']]],
  ['transport', 'Transport', 'expense', 'transport', [['fuel', 'Fuel'], ['rides', 'Rides'], ['loan-interest', 'Loan interest']]],
  ['shopping', 'Shopping', 'expense', 'shopping', [['clothing', 'Clothing'], ['home', 'Home']]],
  ['leisure', 'Leisure', 'expense', 'leisure', [['travel', 'Travel'], ['events', 'Events']]],
  ['health', 'Health', 'expense', 'health', [['gym', 'Gym'], ['pharmacy', 'Pharmacy']]],
  ['education', 'Education', 'expense', 'education', [['books', 'Books'], ['courses', 'Courses']]],
  ['digital', 'Subscriptions', 'expense', 'digital', [['streaming', 'Streaming'], ['software', 'Software']]],
  ['insurance', 'Insurance', 'expense', 'insurance'],
  ['other', 'Other', 'expense', 'other', [['gifts', 'Gifts'], ['fees', 'Fees']]],
  ['market', 'Market movement', 'adjustment', 'adjustment'],
]

function buildCategories(): Category[] {
  const out: Category[] = []
  CATEGORY_TREE.forEach(([id, name, kind, color, children], i) => {
    out.push({ id: `cat-${id}`, parentId: null, name, kind, color, icon: null, sort: i * 10 })
    children?.forEach(([cid, cname], j) => {
      out.push({ id: `cat-${cid}`, parentId: `cat-${id}`, name: cname, kind, color, icon: null, sort: i * 10 + j + 1 })
    })
  })
  return out
}

const BUDGETS: Budget[] = [
  { categoryId: 'cat-food', monthlyLimit: cents(1_150) },
  { categoryId: 'cat-transport', monthlyLimit: cents(340) },
  { categoryId: 'cat-shopping', monthlyLimit: cents(380) },
  { categoryId: 'cat-leisure', monthlyLimit: cents(420) },
  { categoryId: 'cat-health', monthlyLimit: cents(140) },
  { categoryId: 'cat-digital', monthlyLimit: cents(80) },
]

interface Draft {
  date: string
  payee: string
  raw?: string
  from: string
  to: string
  amount: number
  memo?: string
}

const pick = <T,>(rnd: () => number, list: readonly T[]) => list[Math.floor(rnd() * list.length)]
const between = (rnd: () => number, a: number, b: number) => a + (b - a) * rnd()

export function createSeed(today = new Date()): Snapshot {
  const rnd = mulberry32(20261211)
  const todayIso = isoDay(today)
  const drafts: Draft[] = []
  const start = addMonths(today, -6)

  const add = (d: Date, day: number, draft: Omit<Draft, 'date'>) => {
    const date = new Date(d.getFullYear(), d.getMonth(), Math.min(day, daysInMonth(d)))
    const iso = isoDay(date)
    if (iso <= todayIso) drafts.push({ ...draft, date: iso })
  }
  const spread = (d: Date, n: number, make: () => Omit<Draft, 'date'>) => {
    for (let i = 0; i < n; i++) add(d, 1 + Math.floor(rnd() * daysInMonth(d)), make())
  }

  for (let m = 0; m <= 6; m++) {
    const month = addMonths(start, m)
    const isDecember = month.getMonth() === 11

    // Income
    add(month, 5, { payee: 'Lumen Labs', raw: 'LUMEN LABS INC PAYROLL PPD', from: 'cat-salary', to: 'acc-checking', amount: cents(6_850) })
    for (let i = 0, n = Math.floor(rnd() * 3); i < n; i++)
      add(month, 8 + Math.floor(rnd() * 18), { payee: pick(rnd, ['Atlas Studio', 'Okapi Design Co.', 'Ferro & Partners']), from: 'cat-freelance', to: 'acc-checking', amount: cents(between(rnd, 650, 2_300)), memo: 'Invoice' })
    add(month, 31, { payee: 'Northwind Bank', raw: 'INTEREST PAYMENT', from: 'cat-interest', to: 'acc-savings', amount: cents(between(rnd, 58, 72)) })

    // Fixed costs
    add(month, 1, { payee: 'Parkside Residences', raw: 'ACH PARKSIDE RES 0049', from: 'acc-checking', to: 'cat-rent', amount: cents(2_150) })
    add(month, 14, { payee: 'City Power & Water', from: 'acc-checking', to: 'cat-utilities', amount: cents(between(rnd, 118, 196)) })
    add(month, 9, { payee: 'Fibernet', from: 'acc-card', to: 'cat-internet', amount: cents(79.9) })
    add(month, 3, { payee: 'Forge Gym', from: 'acc-card', to: 'cat-gym', amount: cents(49) })
    add(month, 7, { payee: 'Netflix', raw: 'NETFLIX.COM 866-579', from: 'acc-card', to: 'cat-streaming', amount: cents(15.49) })
    add(month, 12, { payee: 'Spotify', raw: 'SPOTIFY P2A91F0C', from: 'acc-card', to: 'cat-streaming', amount: cents(11.99) })
    add(month, 20, { payee: 'iCloud+', raw: 'APPLE.COM/BILL', from: 'acc-card', to: 'cat-software', amount: cents(2.99) })
    add(month, 16, { payee: 'GitHub', from: 'acc-card', to: 'cat-software', amount: cents(10) })
    add(month, 22, { payee: 'Shieldline Insurance', from: 'acc-checking', to: 'cat-insurance', amount: cents(138) })

    // Loan: principal is a transfer, interest is an expense
    add(month, 18, { payee: 'Mesa Credit Union', memo: 'Principal', from: 'acc-checking', to: 'acc-loan', amount: cents(352) })
    add(month, 18, { payee: 'Mesa Credit Union', memo: 'Interest', from: 'acc-checking', to: 'cat-loan-interest', amount: cents(60) })

    // Saving & investing
    add(month, 6, { payee: 'Transfer to savings', from: 'acc-checking', to: 'acc-savings', amount: cents(800) })
    add(month, 6, { payee: 'Harbor Invest', memo: 'Monthly contribution', from: 'acc-checking', to: 'acc-brokerage', amount: cents(600) })

    // Variable spending
    const grocers = [['Whole Foods', 'WHOLEFDS MKT #10234'], ['Trader Joe’s', 'TRADER JOE S #552'], ['Green Basket', 'GREEN BASKET MKT']] as const
    spread(month, 6 + Math.floor(rnd() * 3), () => {
      const [payee, raw] = pick(rnd, grocers)
      return { payee, raw, from: 'acc-card', to: 'cat-groceries', amount: cents(between(rnd, 38, 172)) }
    })
    spread(month, 5 + Math.floor(rnd() * (isDecember ? 7 : 4)), () => ({
      payee: pick(rnd, ['Osteria Nonna', 'Sora Ramen', 'Taqueria Luz', 'The Copper Pot', 'Little Saigon', 'Burger Yard']),
      from: 'acc-card',
      to: 'cat-restaurants',
      amount: cents(between(rnd, 19, isDecember ? 120 : 88)),
    }))
    spread(month, 8 + Math.floor(rnd() * 6), () => ({
      payee: pick(rnd, ['Blue Bottle', 'Corner Café', 'Ritual Roasters']),
      from: rnd() < 0.3 ? 'acc-cash' : 'acc-card',
      to: 'cat-coffee',
      amount: cents(between(rnd, 4.5, 7.8)),
    }))
    spread(month, 2 + Math.floor(rnd() * 2), () => ({ payee: pick(rnd, ['Shell', 'Chevron']), from: 'acc-card', to: 'cat-fuel', amount: cents(between(rnd, 42, 74)) }))
    spread(month, 2 + Math.floor(rnd() * 4), () => ({ payee: pick(rnd, ['Uber', 'Lyft']), raw: 'UBER *TRIP HELP.UBER.COM', from: 'acc-card', to: 'cat-rides', amount: cents(between(rnd, 9, 34)) }))
    spread(month, 1 + Math.floor(rnd() * (isDecember ? 5 : 2)), () => ({
      payee: pick(rnd, ['Uniqlo', 'Muji', 'IKEA', 'Everlane', 'Target']),
      from: 'acc-card',
      to: rnd() < 0.5 ? 'cat-clothing' : 'cat-home',
      amount: cents(between(rnd, 24, isDecember ? 310 : 190)),
    }))
    spread(month, Math.floor(rnd() * 3), () => ({ payee: pick(rnd, ['Fox Theatre', 'Night Market', 'Comedy Cellar']), from: 'acc-card', to: 'cat-events', amount: cents(between(rnd, 28, 140)) }))
    spread(month, Math.floor(rnd() * 3), () => ({ payee: 'Walgreens', from: 'acc-card', to: 'cat-pharmacy', amount: cents(between(rnd, 9, 54)) }))
    if (rnd() < 0.55) spread(month, 1, () => ({ payee: 'Bookshop', from: 'acc-card', to: 'cat-books', amount: cents(between(rnd, 14, 46)) }))
    if (m === 2) add(month, 11, { payee: 'Coursera', memo: 'Data visualization specialization', from: 'acc-card', to: 'cat-courses', amount: cents(249) })
    if (m === 3) {
      add(month, 19, { payee: 'Azul Airlines', memo: 'Lisbon trip', from: 'acc-card', to: 'cat-travel', amount: cents(684) })
      add(month, 21, { payee: 'Casa do Rio', memo: 'Lisbon trip', from: 'acc-card', to: 'cat-travel', amount: cents(512) })
    }
    if (isDecember) spread(month, 3, () => ({ payee: pick(rnd, ['Etsy', 'Paper Source']), from: 'acc-card', to: 'cat-gifts', amount: cents(between(rnd, 22, 95)) }))
    if (rnd() < 0.3) add(month, 2 + Math.floor(rnd() * 24), { payee: 'ATM', memo: 'Cash withdrawal', from: 'acc-checking', to: 'acc-cash', amount: cents(60) })

    // Market drift on the brokerage account
    const drift = between(rnd, -0.018, 0.034)
    add(month, 28, { payee: 'Harbor Invest', memo: 'Market value update', from: drift >= 0 ? 'cat-market' : 'acc-brokerage', to: drift >= 0 ? 'acc-brokerage' : 'cat-market', amount: cents(Math.abs(41_800 * drift)) })
  }

  // Card statement paid in full on the 25th
  drafts.sort((a, b) => a.date.localeCompare(b.date))
  for (let m = 1; m <= 6; m++) {
    const month = addMonths(start, m)
    const payDay = isoDay(new Date(month.getFullYear(), month.getMonth(), 25))
    const fromDay = isoDay(new Date(month.getFullYear(), month.getMonth() - 1, 25))
    if (payDay > todayIso) continue
    const statement = drafts.filter((d) => d.from === 'acc-card' && d.date >= fromDay && d.date < payDay).reduce((s, d) => s + d.amount, 0)
    if (statement > 0) drafts.push({ date: payDay, payee: 'Card payment', memo: 'Statement balance', from: 'acc-checking', to: 'acc-card', amount: statement })
  }

  const transactions: Transaction[] = drafts
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((d, i) => {
      const id = `txn-${i.toString(36)}-${d.date}`
      const isAccount = (x: string) => x.startsWith('acc-')
      const ageDays = (Date.parse(todayIso) - Date.parse(d.date)) / 86_400_000
      return {
        id,
        date: d.date,
        payee: d.payee,
        rawPayee: d.raw ?? null,
        memo: d.memo ?? null,
        status: ageDays < 2 && d.from === 'acc-card' ? 'pending' : ageDays > 45 ? 'reconciled' : 'cleared',
        tags: d.memo?.includes('Lisbon') ? ['lisbon-2026'] : [],
        postings: [
          { id: `${id}-a`, accountId: isAccount(d.from) ? d.from : null, categoryId: isAccount(d.from) ? null : d.from, amount: -d.amount },
          { id: `${id}-b`, accountId: isAccount(d.to) ? d.to : null, categoryId: isAccount(d.to) ? null : d.to, amount: d.amount },
        ],
      }
    })

  return { accounts: ACCOUNTS, categories: buildCategories(), transactions, budgets: BUDGETS }
}

/** A clean slate for a new profile: the category tree and two everyday accounts. */
export function createStarter(): Snapshot {
  return {
    accounts: ACCOUNTS.filter((a) => a.id === 'acc-checking' || a.id === 'acc-cash'),
    categories: buildCategories(),
    transactions: [],
    budgets: [],
  }
}
