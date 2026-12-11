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

type Locale = 'en' | 'pt-BR'

// ── Built-in names, per language ────────────────────────────────────────

const ACCOUNT_NAMES: Record<Locale, Record<string, [name: string, institution: string | null]>> = {
  en: {
    'acc-checking': ['Everyday Checking', 'Northwind Bank'],
    'acc-savings': ['High-Yield Savings', 'Northwind Bank'],
    'acc-brokerage': ['Index Portfolio', 'Harbor Invest'],
    'acc-cash': ['Wallet', null],
    'acc-card': ['Everyday Card', 'Northwind Bank'],
    'acc-loan': ['Car Loan', 'Mesa Credit Union'],
  },
  'pt-BR': {
    'acc-checking': ['Conta corrente', 'Banco Aurora'],
    'acc-savings': ['Reserva de emergência', 'Banco Aurora'],
    'acc-brokerage': ['Carteira de índices', 'Porto Invest'],
    'acc-cash': ['Dinheiro', null],
    'acc-card': ['Cartão de crédito', 'Banco Aurora'],
    'acc-loan': ['Financiamento do carro', 'Cooperativa Serra'],
  },
}

const CATEGORY_NAMES: Record<Locale, Record<string, string>> = {
  en: {
    income: 'Income', salary: 'Salary', freelance: 'Freelance', interest: 'Interest',
    housing: 'Housing', rent: 'Rent', utilities: 'Utilities', internet: 'Internet',
    food: 'Food', groceries: 'Groceries', restaurants: 'Restaurants', coffee: 'Coffee',
    transport: 'Transport', fuel: 'Fuel', rides: 'Rides', 'loan-interest': 'Loan interest',
    shopping: 'Shopping', clothing: 'Clothing', home: 'Home',
    leisure: 'Leisure', travel: 'Travel', events: 'Events',
    health: 'Health', gym: 'Gym', pharmacy: 'Pharmacy',
    education: 'Education', books: 'Books', courses: 'Courses',
    digital: 'Subscriptions', streaming: 'Streaming', software: 'Software',
    insurance: 'Insurance',
    other: 'Other', gifts: 'Gifts', fees: 'Fees',
    market: 'Market movement',
  },
  'pt-BR': {
    income: 'Renda', salary: 'Salário', freelance: 'Freelas', interest: 'Rendimentos',
    housing: 'Moradia', rent: 'Aluguel', utilities: 'Contas da casa', internet: 'Internet',
    food: 'Alimentação', groceries: 'Mercado', restaurants: 'Restaurantes', coffee: 'Café',
    transport: 'Transporte', fuel: 'Combustível', rides: 'Corridas', 'loan-interest': 'Juros do financiamento',
    shopping: 'Compras', clothing: 'Roupas', home: 'Casa',
    leisure: 'Lazer', travel: 'Viagens', events: 'Eventos',
    health: 'Saúde', gym: 'Academia', pharmacy: 'Farmácia',
    education: 'Educação', books: 'Livros', courses: 'Cursos',
    digital: 'Assinaturas', streaming: 'Streaming', software: 'Software',
    insurance: 'Seguros',
    other: 'Outros', gifts: 'Presentes', fees: 'Tarifas',
    market: 'Variação de mercado',
  },
}

const ACCOUNT_SHAPES: Omit<Account, 'name' | 'institution' | 'currency'>[] = [
  { id: 'acc-checking', kind: 'asset', subtype: 'checking', color: null, openingBalance: cents(5_420), archived: false, sort: 0 },
  { id: 'acc-savings', kind: 'asset', subtype: 'savings', color: null, openingBalance: cents(18_300), archived: false, sort: 1 },
  { id: 'acc-brokerage', kind: 'asset', subtype: 'investment', color: null, openingBalance: cents(41_800), archived: false, sort: 2 },
  { id: 'acc-cash', kind: 'asset', subtype: 'cash', color: null, openingBalance: cents(140), archived: false, sort: 3 },
  { id: 'acc-card', kind: 'liability', subtype: 'credit', color: null, openingBalance: cents(-1_180), archived: false, sort: 4 },
  { id: 'acc-loan', kind: 'liability', subtype: 'loan', color: null, openingBalance: cents(-14_600), archived: false, sort: 5 },
]

function buildAccounts(locale: Locale): Account[] {
  const currency = locale === 'pt-BR' ? 'BRL' : 'USD'
  return ACCOUNT_SHAPES.map((a) => {
    const [name, institution] = ACCOUNT_NAMES[locale][a.id]
    return { ...a, name, institution, currency }
  })
}

type CatDef = [id: string, kind: Category['kind'], color: string, children?: string[]]

const CATEGORY_TREE: CatDef[] = [
  ['income', 'income', 'income', ['salary', 'freelance', 'interest']],
  ['housing', 'expense', 'housing', ['rent', 'utilities', 'internet']],
  ['food', 'expense', 'food', ['groceries', 'restaurants', 'coffee']],
  ['transport', 'expense', 'transport', ['fuel', 'rides', 'loan-interest']],
  ['shopping', 'expense', 'shopping', ['clothing', 'home']],
  ['leisure', 'expense', 'leisure', ['travel', 'events']],
  ['health', 'expense', 'health', ['gym', 'pharmacy']],
  ['education', 'expense', 'education', ['books', 'courses']],
  ['digital', 'expense', 'digital', ['streaming', 'software']],
  ['insurance', 'expense', 'insurance'],
  ['other', 'expense', 'other', ['gifts', 'fees']],
  ['market', 'adjustment', 'adjustment'],
]

function buildCategories(locale: Locale): Category[] {
  const names = CATEGORY_NAMES[locale]
  const out: Category[] = []
  CATEGORY_TREE.forEach(([id, kind, color, children], i) => {
    out.push({ id: `cat-${id}`, parentId: null, name: names[id], kind, color, icon: null, sort: i * 10 })
    children?.forEach((cid, j) => {
      out.push({ id: `cat-${cid}`, parentId: `cat-${id}`, name: names[cid], kind, color, icon: null, sort: i * 10 + j + 1 })
    })
  })
  return out
}

/**
 * Built-in accounts and categories follow the app language as long as they
 * still carry a built-in name; anything the person renamed is left alone.
 */
export function localizeSnapshot(snap: Snapshot, locale: Locale): Snapshot {
  const builtIn = (table: Record<Locale, Record<string, string>>, key: string, current: string) =>
    key in table.en && (current === table.en[key] || current === table['pt-BR'][key]) ? table[locale][key] : current
  const catNames = CATEGORY_NAMES
  const accName = { en: {} as Record<string, string>, 'pt-BR': {} as Record<string, string> }
  const accInst = { en: {} as Record<string, string>, 'pt-BR': {} as Record<string, string> }
  for (const l of ['en', 'pt-BR'] as const)
    for (const [id, [name, inst]] of Object.entries(ACCOUNT_NAMES[l])) {
      accName[l][id] = name
      if (inst) accInst[l][id] = inst
    }
  return {
    ...snap,
    categories: snap.categories.map((c) => {
      const key = c.id.replace(/^cat-/, '')
      const name = builtIn(catNames, key, c.name)
      return name === c.name ? c : { ...c, name }
    }),
    accounts: snap.accounts.map((a) => {
      const name = builtIn(accName, a.id, a.name)
      const institution = a.institution ? builtIn(accInst, a.id, a.institution) : a.institution
      return name === a.name && institution === a.institution ? a : { ...a, name, institution }
    }),
  }
}

/** Sample merchants and notes, per language. */
const SAMPLE = {
  en: {
    payroll: ['Lumen Labs', 'LUMEN LABS INC PAYROLL PPD'],
    clients: ['Atlas Studio', 'Okapi Design Co.', 'Ferro & Partners'],
    invoice: 'Invoice',
    bank: 'Northwind Bank',
    interestRaw: 'INTEREST PAYMENT',
    rent: ['Parkside Residences', 'ACH PARKSIDE RES 0049'],
    utilities: 'City Power & Water',
    internet: 'Fibernet',
    gym: 'Forge Gym',
    insurer: 'Shieldline Insurance',
    lender: 'Mesa Credit Union',
    principal: 'Principal',
    interest: 'Interest',
    toSavings: 'Transfer to savings',
    broker: 'Harbor Invest',
    contribution: 'Monthly contribution',
    grocers: [['Whole Foods', 'WHOLEFDS MKT #10234'], ['Trader Joe’s', 'TRADER JOE S #552'], ['Green Basket', 'GREEN BASKET MKT']],
    restaurants: ['Osteria Nonna', 'Sora Ramen', 'Taqueria Luz', 'The Copper Pot', 'Little Saigon', 'Burger Yard'],
    coffee: ['Blue Bottle', 'Corner Café', 'Ritual Roasters'],
    fuel: ['Shell', 'Chevron'],
    rides: ['Uber', 'Lyft'],
    ridesRaw: 'UBER *TRIP HELP.UBER.COM',
    stores: ['Uniqlo', 'Muji', 'IKEA', 'Everlane', 'Target'],
    events: ['Fox Theatre', 'Night Market', 'Comedy Cellar'],
    pharmacy: 'Walgreens',
    books: 'Bookshop',
    course: ['Coursera', 'Data visualization specialization'],
    airline: 'Azul Airlines',
    hotel: 'Casa do Rio',
    trip: 'Lisbon trip',
    tag: 'lisbon-2026',
    giftShops: ['Etsy', 'Paper Source'],
    atm: ['ATM', 'Cash withdrawal'],
    market: 'Market value update',
    card: ['Card payment', 'Statement balance'],
  },
  'pt-BR': {
    payroll: ['Lumen Labs', 'LUMEN LABS LTDA SALARIO'],
    clients: ['Estúdio Atlas', 'Okapi Design', 'Ferro & Sócios'],
    invoice: 'Nota fiscal',
    bank: 'Banco Aurora',
    interestRaw: 'RENDIMENTO APLICACAO',
    rent: ['Residencial Parque', 'PIX RESIDENCIAL PARQUE'],
    utilities: 'Luz e água',
    internet: 'Fibra Net',
    gym: 'Academia Forja',
    insurer: 'Escudo Seguros',
    lender: 'Cooperativa Serra',
    principal: 'Amortização',
    interest: 'Juros',
    toSavings: 'Transferência para a reserva',
    broker: 'Porto Invest',
    contribution: 'Aporte mensal',
    grocers: [['Pão de Açúcar', 'PAO DE ACUCAR 1023'], ['Hortifruti', 'HORTIFRUTI LJ 552'], ['Mercado Cesta Verde', 'CESTA VERDE MERCADO']],
    restaurants: ['Cantina da Nonna', 'Sora Lámen', 'Taqueria Luz', 'Panela de Cobre', 'Boteco do Zé', 'Hamburgueria Pátio'],
    coffee: ['Café Fazenda', 'Padaria Central', 'Torra Clara'],
    fuel: ['Shell', 'Ipiranga'],
    rides: ['Uber', '99'],
    ridesRaw: 'UBER *TRIP HELP.UBER.COM',
    stores: ['Renner', 'Muji', 'Tok&Stok', 'C&A', 'Amazon'],
    events: ['Teatro Municipal', 'Feira Noturna', 'Clube da Comédia'],
    pharmacy: 'Drogaria Bem-Estar',
    books: 'Livraria da Vila',
    course: ['Alura', 'Formação em visualização de dados'],
    airline: 'Azul Linhas Aéreas',
    hotel: 'Casa do Rio',
    trip: 'Viagem a Lisboa',
    tag: 'lisboa-2026',
    giftShops: ['Elo7', 'Papelaria Central'],
    atm: ['Caixa eletrônico', 'Saque'],
    market: 'Atualização de mercado',
    card: ['Pagamento da fatura', 'Fatura do cartão'],
  },
} as const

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
  trip?: boolean
}

const pick = <T,>(rnd: () => number, list: readonly T[]) => list[Math.floor(rnd() * list.length)]
const between = (rnd: () => number, a: number, b: number) => a + (b - a) * rnd()

export function createSeed(today = new Date(), locale: Locale = 'en'): Snapshot {
  const L = SAMPLE[locale]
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
    add(month, 5, { payee: L.payroll[0], raw: L.payroll[1], from: 'cat-salary', to: 'acc-checking', amount: cents(6_850) })
    for (let i = 0, n = Math.floor(rnd() * 3); i < n; i++)
      add(month, 8 + Math.floor(rnd() * 18), { payee: pick(rnd, L.clients), from: 'cat-freelance', to: 'acc-checking', amount: cents(between(rnd, 650, 2_300)), memo: L.invoice })
    add(month, 31, { payee: L.bank, raw: L.interestRaw, from: 'cat-interest', to: 'acc-savings', amount: cents(between(rnd, 58, 72)) })

    // Fixed costs
    add(month, 1, { payee: L.rent[0], raw: L.rent[1], from: 'acc-checking', to: 'cat-rent', amount: cents(2_150) })
    add(month, 14, { payee: L.utilities, from: 'acc-checking', to: 'cat-utilities', amount: cents(between(rnd, 118, 196)) })
    add(month, 9, { payee: L.internet, from: 'acc-card', to: 'cat-internet', amount: cents(79.9) })
    add(month, 3, { payee: L.gym, from: 'acc-card', to: 'cat-gym', amount: cents(49) })
    add(month, 7, { payee: 'Netflix', raw: 'NETFLIX.COM 866-579', from: 'acc-card', to: 'cat-streaming', amount: cents(15.49) })
    add(month, 12, { payee: 'Spotify', raw: 'SPOTIFY P2A91F0C', from: 'acc-card', to: 'cat-streaming', amount: cents(11.99) })
    add(month, 20, { payee: 'iCloud+', raw: 'APPLE.COM/BILL', from: 'acc-card', to: 'cat-software', amount: cents(2.99) })
    add(month, 16, { payee: 'GitHub', from: 'acc-card', to: 'cat-software', amount: cents(10) })
    add(month, 22, { payee: L.insurer, from: 'acc-checking', to: 'cat-insurance', amount: cents(138) })

    // Loan: principal is a transfer, interest is an expense
    add(month, 18, { payee: L.lender, memo: L.principal, from: 'acc-checking', to: 'acc-loan', amount: cents(352) })
    add(month, 18, { payee: L.lender, memo: L.interest, from: 'acc-checking', to: 'cat-loan-interest', amount: cents(60) })

    // Saving & investing
    add(month, 6, { payee: L.toSavings, from: 'acc-checking', to: 'acc-savings', amount: cents(800) })
    add(month, 6, { payee: L.broker, memo: L.contribution, from: 'acc-checking', to: 'acc-brokerage', amount: cents(600) })

    // Variable spending
    spread(month, 6 + Math.floor(rnd() * 3), () => {
      const [payee, raw] = pick(rnd, L.grocers as readonly (readonly [string, string])[])
      return { payee, raw, from: 'acc-card', to: 'cat-groceries', amount: cents(between(rnd, 38, 172)) }
    })
    spread(month, 5 + Math.floor(rnd() * (isDecember ? 7 : 4)), () => ({
      payee: pick(rnd, L.restaurants),
      from: 'acc-card',
      to: 'cat-restaurants',
      amount: cents(between(rnd, 19, isDecember ? 120 : 88)),
    }))
    spread(month, 8 + Math.floor(rnd() * 6), () => ({
      payee: pick(rnd, L.coffee),
      from: rnd() < 0.3 ? 'acc-cash' : 'acc-card',
      to: 'cat-coffee',
      amount: cents(between(rnd, 4.5, 7.8)),
    }))
    spread(month, 2 + Math.floor(rnd() * 2), () => ({ payee: pick(rnd, L.fuel), from: 'acc-card', to: 'cat-fuel', amount: cents(between(rnd, 42, 74)) }))
    spread(month, 2 + Math.floor(rnd() * 4), () => ({ payee: pick(rnd, L.rides), raw: L.ridesRaw, from: 'acc-card', to: 'cat-rides', amount: cents(between(rnd, 9, 34)) }))
    spread(month, 1 + Math.floor(rnd() * (isDecember ? 5 : 2)), () => ({
      payee: pick(rnd, L.stores),
      from: 'acc-card',
      to: rnd() < 0.5 ? 'cat-clothing' : 'cat-home',
      amount: cents(between(rnd, 24, isDecember ? 310 : 190)),
    }))
    spread(month, Math.floor(rnd() * 3), () => ({ payee: pick(rnd, L.events), from: 'acc-card', to: 'cat-events', amount: cents(between(rnd, 28, 140)) }))
    spread(month, Math.floor(rnd() * 3), () => ({ payee: L.pharmacy, from: 'acc-card', to: 'cat-pharmacy', amount: cents(between(rnd, 9, 54)) }))
    if (rnd() < 0.55) spread(month, 1, () => ({ payee: L.books, from: 'acc-card', to: 'cat-books', amount: cents(between(rnd, 14, 46)) }))
    if (m === 2) add(month, 11, { payee: L.course[0], memo: L.course[1], from: 'acc-card', to: 'cat-courses', amount: cents(249) })
    if (m === 3) {
      add(month, 19, { payee: L.airline, memo: L.trip, trip: true, from: 'acc-card', to: 'cat-travel', amount: cents(684) })
      add(month, 21, { payee: L.hotel, memo: L.trip, trip: true, from: 'acc-card', to: 'cat-travel', amount: cents(512) })
    }
    if (isDecember) spread(month, 3, () => ({ payee: pick(rnd, L.giftShops), from: 'acc-card', to: 'cat-gifts', amount: cents(between(rnd, 22, 95)) }))
    if (rnd() < 0.3) add(month, 2 + Math.floor(rnd() * 24), { payee: L.atm[0], memo: L.atm[1], from: 'acc-checking', to: 'acc-cash', amount: cents(60) })

    // Market drift on the brokerage account
    const drift = between(rnd, -0.018, 0.034)
    add(month, 28, { payee: L.broker, memo: L.market, from: drift >= 0 ? 'cat-market' : 'acc-brokerage', to: drift >= 0 ? 'acc-brokerage' : 'cat-market', amount: cents(Math.abs(41_800 * drift)) })
  }

  // Card statement paid in full on the 25th
  drafts.sort((a, b) => a.date.localeCompare(b.date))
  for (let m = 1; m <= 6; m++) {
    const month = addMonths(start, m)
    const payDay = isoDay(new Date(month.getFullYear(), month.getMonth(), 25))
    const fromDay = isoDay(new Date(month.getFullYear(), month.getMonth() - 1, 25))
    if (payDay > todayIso) continue
    const statement = drafts.filter((d) => d.from === 'acc-card' && d.date >= fromDay && d.date < payDay).reduce((s, d) => s + d.amount, 0)
    if (statement > 0) drafts.push({ date: payDay, payee: L.card[0], memo: L.card[1], from: 'acc-checking', to: 'acc-card', amount: statement })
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
        tags: d.trip ? [L.tag] : [],
        postings: [
          { id: `${id}-a`, accountId: isAccount(d.from) ? d.from : null, categoryId: isAccount(d.from) ? null : d.from, amount: -d.amount },
          { id: `${id}-b`, accountId: isAccount(d.to) ? d.to : null, categoryId: isAccount(d.to) ? null : d.to, amount: d.amount },
        ],
      }
    })

  return { accounts: buildAccounts(locale), categories: buildCategories(locale), transactions, budgets: BUDGETS }
}

/** A clean slate for a new profile: the category tree and two everyday accounts. */
export function createStarter(locale: Locale = 'en'): Snapshot {
  return {
    accounts: buildAccounts(locale).filter((a) => a.id === 'acc-checking' || a.id === 'acc-cash'),
    categories: buildCategories(locale),
    transactions: [],
    budgets: [],
  }
}
