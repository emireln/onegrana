import { useT } from '@/i18n'
import { AnimatePresence, motion } from 'motion/react'
import { NavLink, useLocation } from 'react-router'
import { LogoMark, Wordmark } from '@/components/brand/Logo'
import { IconEye, IconEyeOff, IconPanel, IconSearch, IconLogout } from '@/components/icons'
import { Kbd, Tooltip } from '@/components/ui/Controls'
import { useSettings } from '@/store/settings'
import { useAuth } from '@/store/auth'
import { cn, SPRING } from '@/lib/cn'
import { NAV, SETTINGS_NAV, type NavItem } from './nav'

export function Sidebar({ onSearch }: { onSearch: () => void }) {
  const t = useT()
  const expanded = useSettings((s) => s.railExpanded)
  const privacy = useSettings((s) => s.privacy)
  const set = useSettings((s) => s.set)
  const user = useAuth((s) => s.user)
  const logout = useAuth((s) => s.logout)
  const { pathname } = useLocation()

  return (
    <motion.aside
      className="relative z-20 flex h-full shrink-0 flex-col py-3"
      initial={false}
      animate={{ width: expanded ? 224 : 64 }}
      transition={{ type: 'spring', stiffness: 320, damping: 34 }}
    >
      <div className="flex h-11 items-center gap-2.5 px-[18px]">
        <LogoMark size={28} className="shrink-0 text-fg" />
        <AnimatePresence>
          {expanded && (
            <motion.span initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -6 }} transition={{ duration: 0.2 }}>
              <Wordmark className="text-[16px] text-fg" />
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      <div className="mt-4 px-3">
        <RailButton tour="search" label={t('nav.search')} hint={<Kbd>Ctrl K</Kbd>} expanded={expanded} onClick={onSearch}>
          <IconSearch size={18} />
        </RailButton>
      </div>

      <nav className="mt-3 flex flex-col gap-1 px-3">
        {NAV.map((item) => (
          <RailLink key={item.to} item={item} expanded={expanded} active={item.to === '/' ? pathname === '/' : pathname.startsWith(item.to)} />
        ))}
      </nav>

      <div className="mt-auto flex flex-col gap-1 px-3">
        <RailButton tour="privacy" label={privacy ? t('common.showAmounts') : t('common.hideAmounts')} expanded={expanded} onClick={() => set({ privacy: !privacy })}>
          {privacy ? <IconEyeOff size={18} /> : <IconEye size={18} />}
        </RailButton>
        <RailLink item={SETTINGS_NAV} expanded={expanded} active={pathname.startsWith('/settings')} />
        <RailButton label={user ? t('nav.signOutAs', { user: user.username }) : t('nav.signOut')} expanded={expanded} onClick={() => void logout()}>
          <IconLogout size={18} />
        </RailButton>
        <RailButton label={expanded ? t('nav.collapse') : t('nav.expand')} expanded={expanded} onClick={() => set({ railExpanded: !expanded })}>
          <IconPanel size={18} />
        </RailButton>
      </div>
    </motion.aside>
  )
}

const itemClass = 'group relative flex h-10 w-full cursor-pointer items-center gap-3 rounded-full px-[11px] text-[13.5px] transition-colors duration-150'

function RailLink({ item, expanded, active }: { item: NavItem; expanded: boolean; active: boolean }) {
  const t = useT()
  const Icon = item.icon
  const label = t(item.label)
  return (
    <Tooltip label={label} disabled={expanded}>
      <NavLink to={item.to} className={cn(itemClass, active ? 'text-fg' : 'text-fg-muted hover:bg-surface hover:text-fg-subtle')} aria-label={label} data-tour={`nav-${item.label.slice(4)}`}>
        {active && <motion.span layoutId="rail-active" className="absolute inset-0 rounded-full bg-surface-hover" transition={SPRING} />}
        <span className="relative z-10 grid size-[18px] shrink-0 place-items-center">
          <Icon size={18} />
        </span>
        <AnimatePresence>
          {expanded && (
            <motion.span className="relative z-10 truncate" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
              {label}
            </motion.span>
          )}
        </AnimatePresence>
      </NavLink>
    </Tooltip>
  )
}

function RailButton({ label, hint, expanded, onClick, children, tour }: { label: string; hint?: React.ReactNode; expanded: boolean; onClick: () => void; children: React.ReactNode; tour?: string }) {
  return (
    <Tooltip label={label} disabled={expanded}>
      <button onClick={onClick} aria-label={label} data-tour={tour} className={cn(itemClass, 'text-fg-muted hover:bg-surface hover:text-fg-subtle')}>
        <span className="grid size-[18px] shrink-0 place-items-center">{children}</span>
        <AnimatePresence>
          {expanded && (
            <motion.span className="flex flex-1 items-center justify-between gap-2 truncate" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
              {label}
              {hint}
            </motion.span>
          )}
        </AnimatePresence>
      </button>
    </Tooltip>
  )
}
