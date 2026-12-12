import { ImportDialog } from '@/features/import/ImportDialog'
import { MascotWidget } from '@/features/assistant/MascotWidget'
import { AccountDialog } from '@/features/accounts/AccountDialog'
import { BudgetDialog } from '@/features/budgets/BudgetEditor'
import { Onboarding } from '@/features/onboarding/Onboarding'
import { useT } from '@/i18n'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect } from 'react'
import { useLocation, useNavigate, useOutlet } from 'react-router'
import { LogoMark, Wordmark } from '@/components/brand/Logo'
import { NewTransactionDialog } from '@/features/transactions/NewTransactionDialog'
import { useLedger } from '@/store/ledger'
import { useAuth } from '@/store/auth'
import { useOnboarding } from '@/store/onboarding'
import { useSettings } from '@/store/settings'
import { useUi } from '@/store/ui'
import { isTauri } from '@/lib/api'
import { cn, EASE } from '@/lib/cn'
import { CommandPalette } from './CommandPalette'
import { NAV, SETTINGS_NAV } from './nav'
import { Sidebar } from './Sidebar'
import { RecoveryCodeDialog } from '@/features/auth/RecoveryCodeDialog'

export function AppShell() {
  const t = useT()
  const outlet = useOutlet()
  const location = useLocation()
  const navigate = useNavigate()
  const status = useLedger((s) => s.status)
  const error = useLedger((s) => s.error)
  const load = useLedger((s) => s.load)
  const privacy = useSettings((s) => s.privacy)
  const locale = useSettings((s) => s.locale)
  const setPalette = useUi((s) => s.setPalette)
  const setNewTxn = useUi((s) => s.setNewTransaction)

  useEffect(() => {
    void load()
  }, [load])

  // Keyboard-first: Ctrl+K palette, Alt+1…6 pages, N new transaction
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest('input, textarea, select, [contenteditable]')
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPalette(!useUi.getState().palette)
      } else if (e.altKey && !typing) {
        const item = [...NAV, SETTINGS_NAV].find((n) => n.shortcut === e.key)
        if (item) {
          e.preventDefault()
          navigate(item.to)
        }
      } else if (e.key === 'n' && !typing && !e.ctrlKey && !e.metaKey) {
        const ui = useUi.getState()
        if (!ui.palette && !ui.accountDialog && !ui.budgetDialog && !ui.importDialog && !useAuth.getState().recoveryCode && !useOnboarding.getState().phase) {
          e.preventDefault()
          setNewTxn(true)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate, setPalette, setNewTxn])

  return (
    <div className="flex h-full bg-root" data-privacy={privacy ? 'on' : 'off'}>
      <Sidebar onSearch={() => setPalette(true)} />
      <main className={cn('relative mr-2 mb-2 min-w-0 flex-1 overflow-hidden rounded-[20px] border border-line-muted bg-canvas', !isTauri && 'mt-2')}>
        {status === 'ready' ? (
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${locale}:${location.pathname}`}
              className="h-full"
              initial={{ opacity: 0, filter: 'blur(6px)' }}
              animate={{ opacity: 1, filter: 'blur(0px)' }}
              exit={{ opacity: 0, filter: 'blur(4px)', transition: { duration: 0.12 } }}
              transition={{ duration: 0.3, ease: EASE }}
            >
              {outlet}
            </motion.div>
          </AnimatePresence>
        ) : (
          <div className="grid h-full place-items-center">
            <div className="flex flex-col items-center gap-4">
              <LogoMark size={64} animate className="text-fg" />
              <motion.div initial={{ opacity: 0, y: 6, filter: 'blur(6px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} transition={{ delay: 0.9, duration: 0.5 }}>
                <Wordmark className="text-[26px] text-fg" />
              </motion.div>
              <p className="text-sm text-fg-muted">{status === 'error' ? t('shell.openError', { error: t.msg(error ?? '') }) : t('shell.opening')}</p>
            </div>
          </div>
        )}
      </main>
      <CommandPalette />
      <NewTransactionDialog />
      <RecoveryCodeDialog />
      <AccountDialog />
      <BudgetDialog />
      <ImportDialog />
      <MascotWidget />
      <Onboarding />
    </div>
  )
}
