import { IconBank, IconCard, IconCash, IconChart, IconLoan, IconVault, type Icon } from '@/components/icons'
import type { AccountKind, AccountSubtype } from '@/lib/types'

export const SUBTYPES: AccountSubtype[] = ['checking', 'savings', 'investment', 'cash', 'credit', 'loan']

export const SUBTYPE_ICON: Record<AccountSubtype, Icon> = {
  checking: IconBank,
  savings: IconVault,
  investment: IconChart,
  cash: IconCash,
  credit: IconCard,
  loan: IconLoan,
}

/** Cards and loans are money owed; everything else is money held. */
export const kindOf = (subtype: AccountSubtype): AccountKind => (subtype === 'credit' || subtype === 'loan' ? 'liability' : 'asset')
