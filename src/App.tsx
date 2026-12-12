import { MotionConfig } from 'motion/react'
import { useEffect } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router'
import { AppShell } from '@/components/layout/AppShell'
import { TitleBar } from '@/components/layout/TitleBar'
import { useSettings } from '@/store/settings'
import { OverviewPage } from '@/pages/Overview'
import { AssistantPage } from '@/pages/Assistant'
import { TransactionsPage } from '@/pages/Transactions'
import { AccountsPage } from '@/pages/Accounts'
import { BudgetsPage } from '@/pages/Budgets'
import { ReportsPage } from '@/pages/Reports'
import { SettingsPage } from '@/pages/Settings'
import { AuthPage } from '@/pages/Auth'
import { LogoMark } from '@/components/brand/Logo'
import { useAuth } from '@/store/auth'

function useTheme() {
  const theme = useSettings((s) => s.theme)
  const reduced = useSettings((s) => s.reducedMotion)
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: light)')
    const apply = () => {
      const light = theme === 'light' || (theme === 'system' && media.matches)
      document.documentElement.classList.toggle('light', light)
      document.documentElement.classList.toggle('dark', !light)
    }
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [theme])
  const locale = useSettings((s) => s.locale)
  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])
  useEffect(() => {
    document.documentElement.dataset.motion = reduced ? 'reduced' : 'full'
  }, [reduced])
  return reduced
}

export function App() {
  const reduced = useTheme()
  const status = useAuth((s) => s.status)
  const restore = useAuth((s) => s.restore)
  useEffect(() => {
    void restore()
  }, [restore])

  return (
    <MotionConfig reducedMotion={reduced ? 'always' : 'user'}>
      <div className="flex h-full flex-col bg-root">
        <TitleBar />
        <div className="min-h-0 flex-1 overflow-hidden">
          {status === 'checking' ? (
            <div className="grid h-full place-items-center bg-root">
              <LogoMark size={56} animate />
            </div>
          ) : status === 'signedOut' ? (
            <AuthPage />
          ) : (
            <HashRouter>
              <Routes>
                <Route element={<AppShell />}>
                  <Route index element={<OverviewPage />} />
                  <Route path="assistant" element={<AssistantPage />} />
                  <Route path="transactions" element={<TransactionsPage />} />
                  <Route path="accounts" element={<AccountsPage />} />
                  <Route path="budgets" element={<BudgetsPage />} />
                  <Route path="reports" element={<ReportsPage />} />
                  <Route path="settings" element={<SettingsPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Route>
              </Routes>
            </HashRouter>
          )}
        </div>
      </div>
    </MotionConfig>
  )
}
