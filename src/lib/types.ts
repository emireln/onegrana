// Mirrors src-tauri/src/ledger.rs. Money is always integer minor units (cents).

export type AccountKind = 'asset' | 'liability'
export type AccountSubtype = 'checking' | 'savings' | 'credit' | 'investment' | 'cash' | 'loan'
export type CategoryKind = 'income' | 'expense' | 'adjustment'
export type TxnStatus = 'pending' | 'cleared' | 'reconciled'

export interface Account {
  id: string
  name: string
  kind: AccountKind
  subtype: AccountSubtype
  currency: string
  institution: string | null
  color: string | null
  openingBalance: number
  archived: boolean
  sort: number
}

export interface Category {
  id: string
  parentId: string | null
  name: string
  kind: CategoryKind
  /** Palette key, e.g. "food" → var(--cat-food) */
  color: string | null
  icon: string | null
  sort: number
}

export interface Posting {
  id: string
  accountId: string | null
  categoryId: string | null
  amount: number
}

export interface Transaction {
  id: string
  /** ISO date, YYYY-MM-DD */
  date: string
  payee: string
  rawPayee: string | null
  memo: string | null
  status: TxnStatus
  tags: string[]
  postings: Posting[]
}

export interface Budget {
  categoryId: string
  monthlyLimit: number
}

export interface Snapshot {
  accounts: Account[]
  categories: Category[]
  transactions: Transaction[]
  budgets: Budget[]
}
