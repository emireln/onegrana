import { IconAllocate, IconBank, IconFlow, IconHex, IconOverview, IconSankey, IconSprout, type Icon } from '@/components/icons'

export interface NavItem {
  to: string
  label: string
  icon: Icon
  shortcut: string
}

export const NAV: NavItem[] = [
  { to: '/', label: 'Overview', icon: IconOverview, shortcut: '1' },
  { to: '/assistant', label: 'Assistant', icon: IconSprout, shortcut: '2' },
  { to: '/transactions', label: 'Transactions', icon: IconFlow, shortcut: '3' },
  { to: '/accounts', label: 'Accounts', icon: IconBank, shortcut: '4' },
  { to: '/budgets', label: 'Budgets', icon: IconAllocate, shortcut: '5' },
  { to: '/reports', label: 'Reports', icon: IconSankey, shortcut: '6' },
]

export const SETTINGS_NAV: NavItem = { to: '/settings', label: 'Settings', icon: IconHex, shortcut: ',' }
