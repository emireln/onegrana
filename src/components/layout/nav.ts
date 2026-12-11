import { IconAllocate, IconBank, IconFlow, IconHex, IconOverview, IconSankey, IconSprout, type Icon } from '@/components/icons'

import type { TKey } from '@/i18n'

export interface NavItem {
  to: string
  label: TKey
  icon: Icon
  shortcut: string
}

export const NAV: NavItem[] = [
  { to: '/', label: 'nav.overview', icon: IconOverview, shortcut: '1' },
  { to: '/assistant', label: 'nav.assistant', icon: IconSprout, shortcut: '2' },
  { to: '/transactions', label: 'nav.transactions', icon: IconFlow, shortcut: '3' },
  { to: '/accounts', label: 'nav.accounts', icon: IconBank, shortcut: '4' },
  { to: '/budgets', label: 'nav.budgets', icon: IconAllocate, shortcut: '5' },
  { to: '/reports', label: 'nav.reports', icon: IconSankey, shortcut: '6' },
]

export const SETTINGS_NAV: NavItem = { to: '/settings', label: 'nav.settings', icon: IconHex, shortcut: ',' }
