import { useOnboarding } from '@/store/onboarding'
import { CURRENCIES } from '@/lib/currencies'
import { useT } from '@/i18n'
import { useAuth } from '@/store/auth'
import { LanguageSwitcher } from '@/components/i18n/LanguageSwitcher'
import { motion } from 'motion/react'
import { useCallback, useEffect, useState } from 'react'
import { Page } from '@/components/layout/Page'
import { Card, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Segmented, Switch } from '@/components/ui/Controls'
import { Select } from '@/components/ui/Select'
import { ProviderLogo } from '@/components/ui/ProviderLogo'
import { IconMonitor, IconMoon, IconSun } from '@/components/icons'
import { LogoMark, Wordmark } from '@/components/brand/Logo'
import { ProviderPanel } from '@/features/settings/ProviderPanel'
import { PROVIDERS, providerById } from '@/lib/providers'
import { secretsApi } from '@/lib/api'
import { useSettings, type Theme } from '@/store/settings'
import { useLocalModels } from '@/store/localModels'
import { useLedger } from '@/store/ledger'
import { isoDay } from '@/lib/format'
import { cn, SPRING } from '@/lib/cn'


export function SettingsPage() {
  const t = useT()
  const setLocale = useAuth((x) => x.setLocale)
  const s = useSettings()
  const installed = useLocalModels((st) => st.lists)
  const snapshot = useLedger((x) => x.snapshot)
  const [selected, setSelected] = useState(s.provider)
  const [keys, setKeys] = useState<Record<string, boolean>>({})

  const refreshKeys = useCallback(() => void secretsApi.status(PROVIDERS.map((p) => p.id)).then(setKeys), [])
  useEffect(refreshKeys, [refreshKeys])

  const exportJson = () => {
    if (!snapshot) return
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `onegrana-${isoDay(new Date())}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <Page title={t('nav.settings')}>
      <div className="space-y-4">
        <Card>
          <CardHeader label={t('settings.ai')} />
          <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
            <ul className="space-y-0.5">
              {PROVIDERS.map((p, i) => (
                <motion.li key={p.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + i * 0.025 }}>
                  <button
                    onClick={() => setSelected(p.id)}
                    className={cn('relative flex w-full cursor-pointer items-center gap-3 rounded-[14px] px-2.5 py-2 text-left transition-colors', selected === p.id ? 'text-fg' : 'text-fg-subtle hover:bg-surface-hover/50')}
                  >
                    {selected === p.id && <motion.span layoutId="provider-active" className="absolute inset-0 rounded-[14px] bg-surface-hover" transition={SPRING} />}
                    <ProviderLogo provider={p} size={32} className="relative" />
                    <span className="relative min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-medium">{p.name}</span>
                      <span className="block truncate text-[11px] text-fg-muted">{p.company === 'Local' ? t('provider.local') : p.company}</span>
                    </span>
                    {(p.local ? !!installed[p.id]?.length : keys[p.id] || !p.requiresKey) && <span className="relative size-1.5 rounded-full bg-accent" />}
                  </button>
                </motion.li>
              ))}
            </ul>
            <div className="min-w-0 lg:border-l lg:border-line-muted lg:pl-6">
              <ProviderPanel provider={providerById(selected)} hasKey={!!keys[selected]} onKeyChange={refreshKeys} />
            </div>
          </div>
        </Card>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card index={1}>
            <CardHeader label={t('settings.appearance')} />
            <Row title={t('lang.label')}>
              <LanguageSwitcher value={s.locale} onChange={(l) => void setLocale(l)} />
            </Row>
            <Row title={t('settings.theme')}>
              <Segmented<Theme>
                value={s.theme}
                onChange={(theme) => s.set({ theme })}
                options={[
                  { value: 'dark', label: <><IconMoon size={13} /> {t('theme.dark')}</> },
                  { value: 'light', label: <><IconSun size={13} /> {t('theme.light')}</> },
                  { value: 'system', label: <><IconMonitor size={13} /> {t('theme.auto')}</> },
                ]}
              />
            </Row>
            <Row title={t('settings.reduceMotion')}>
              <Switch checked={s.reducedMotion} onChange={(reducedMotion) => s.set({ reducedMotion })} label={t('settings.reduceMotion')} />
            </Row>
            <Row title={t('settings.widget')}>
              <Switch checked={s.mascotWidget} onChange={(mascotWidget) => s.set({ mascotWidget })} label={t('settings.widget')} />
            </Row>
            <Row title={t('common.hideAmounts')}>
              <Switch checked={s.privacy} onChange={(privacy) => s.set({ privacy })} label={t('common.hideAmounts')} />
            </Row>
            <Row title={t('settings.currency')}>
              <Select
                variant="pill"
                value={s.currency}
                onChange={(currency) => s.set({ currency })}
                className="min-w-40"
                options={CURRENCIES.map((code) => ({ value: code, label: code, hint: t(`currency.${code}`) }))}
              />
            </Row>
          </Card>

          <Card index={2}>
            <CardHeader label={t('settings.data')} />
            <Row title={t('settings.tour')}>
              <Button variant="outline" size="sm" onClick={() => useOnboarding.getState().start('setup')}>
                {t('settings.startTour')}
              </Button>
            </Row>
            <Row title={t('settings.export')}>
              <Button variant="outline" size="sm" onClick={exportJson}>
                {t('settings.export')}
              </Button>
            </Row>
            <div className="mt-4 flex items-center gap-3 rounded-[16px] border border-line-muted bg-canvas/60 p-4">
              <LogoMark size={36} className="text-fg" />
              <div className="text-xs text-fg-muted">
                <div className="flex items-baseline gap-2 text-fg"><Wordmark className="text-[15px]" /><span className="font-mono text-[11px] text-fg-muted">v{__APP_VERSION__}</span></div>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </Page>
  )
}

function Row({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-6 border-b border-line-muted py-3.5 last:border-0">
      <div className="min-w-0">
        <div className="text-[13.5px] font-medium text-fg">{title}</div>
      </div>
      {children}
    </div>
  )
}
