/**
 * What a brand-new profile starts with: the category tree and nothing else.
 * Accounts, budgets and transactions are always the person's own.
 */
import type { Category, Snapshot } from './types'

type Locale = 'en' | 'pt-BR'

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

/** Built-in category names follow the app language until the person renames one. */
export function localizeSnapshot(snap: Snapshot, locale: Locale): Snapshot {
  return {
    ...snap,
    categories: snap.categories.map((c) => {
      const key = c.id.replace(/^cat-/, '')
      if (!(key in CATEGORY_NAMES.en)) return c
      const builtIn = c.name === CATEGORY_NAMES.en[key] || c.name === CATEGORY_NAMES['pt-BR'][key]
      return builtIn && c.name !== CATEGORY_NAMES[locale][key] ? { ...c, name: CATEGORY_NAMES[locale][key] } : c
    }),
  }
}

export function createStarter(locale: Locale = 'en'): Snapshot {
  return { accounts: [], categories: buildCategories(locale), transactions: [], budgets: [] }
}

/**
 * Earlier builds filled new profiles with a generated sample year. Its
 * transaction ids ("txn-<n>-<date>") never come from the app itself, so a
 * ledger holding them alongside the sample brokerage account is sample data.
 */
export function isSampleLedger(snap: Snapshot): boolean {
  return snap.accounts.some((a) => a.id === 'acc-brokerage') && snap.transactions.some((t) => /^txn-[0-9a-z]+-\d{4}-\d{2}-\d{2}$/.test(t.id))
}
