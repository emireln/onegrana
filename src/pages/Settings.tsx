import { motion } from 'motion/react'
import { useCallback, useEffect, useState } from 'react'
import { Page } from '@/components/layout/Page'
import { Card, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Segmented, Switch } from '@/components/ui/Controls'
import { Select } from '@/components/ui/Select'
import { ProviderLogo } from '@/components/ui/ProviderLogo'
import { IconDatabase, IconMonitor, IconMoon, IconSun } from '@/components/icons'
import { LogoMark, Wordmark } from '@/components/brand/Logo'
import { ProviderPanel } from '@/features/settings/ProviderPanel'
import { PROVIDERS, providerById } from '@/lib/providers'
import { isTauri, secretsApi } from '@/lib/api'
import { useSettings, type Theme } from '@/store/settings'
import { useLedger } from '@/store/ledger'
import { cn, SPRING } from '@/lib/cn'

const CURRENCIES = [
  ['USD', 'US dollar'],
  ['BRL', 'Brazilian real'],
  ['EUR', 'Euro'],
  ['GBP', 'British pound'],
  ['CAD', 'Canadian dollar'],
  ['JPY', 'Japanese yen'],
  ['AUD', 'Australian dollar'],
  ['CHF', 'Swiss franc'],
] as const

export function SettingsPage() {
  const s = useSettings()
  const snapshot = useLedger((x) => x.snapshot)
  const resetDemo = useLedger((x) => x.resetDemo)
  const [selected, setSelected] = useState(s.provider)
  const [keys, setKeys] = useState<Record<string, boolean>>({})

  const refreshKeys = useCallback(() => void secretsApi.status(PROVIDERS.map((p) => p.id)).then(setKeys), [])
  useEffect(refreshKeys, [refreshKeys])

  const exportJson = () => {
    if (!snapshot) return
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `buckstree-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <Page eyebrow="Preferences" title="Settings">
      <div className="space-y-4">
        <Card>
          <CardHeader label="AI providers" title="Bring your own key" />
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
                      <span className="block truncate text-[11px] text-fg-muted">{p.company}</span>
                    </span>
                    {(keys[p.id] || !p.requiresKey) && <span className="relative size-1.5 rounded-full bg-accent" />}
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
            <CardHeader label="Appearance" />
            <Row title="Theme" description="Follow the system or pin a look.">
              <Segmented<Theme>
                value={s.theme}
                onChange={(theme) => s.set({ theme })}
                options={[
                  { value: 'dark', label: <><IconMoon size={13} /> Dark</> },
                  { value: 'light', label: <><IconSun size={13} /> Light</> },
                  { value: 'system', label: <><IconMonitor size={13} /> Auto</> },
                ]}
              />
            </Row>
            <Row title="Reduce motion" description="Skip chart and page animations.">
              <Switch checked={s.reducedMotion} onChange={(reducedMotion) => s.set({ reducedMotion })} label="Reduce motion" />
            </Row>
            <Row title="Hide amounts" description="Blur every figure until hovered.">
              <Switch checked={s.privacy} onChange={(privacy) => s.set({ privacy })} label="Hide amounts" />
            </Row>
            <Row title="Display currency" description="Used for formatting across the app.">
              <Select
                variant="pill"
                value={s.currency}
                onChange={(currency) => s.set({ currency })}
                className="min-w-40"
                options={CURRENCIES.map(([code, name]) => ({ value: code, label: code, hint: name }))}
              />
            </Row>
          </Card>

          <Card index={2}>
            <CardHeader label="Data" />
            <Row title="Storage" description={isTauri ? 'A local SQLite ledger in your app data folder. Nothing leaves this computer unless you ask an AI provider.' : 'Browser preview: demo data lives in this tab’s local storage.'}>
              <IconDatabase size={18} className="text-fg-muted" />
            </Row>
            <Row title="Export" description={`${snapshot?.transactions.length.toLocaleString() ?? 0} transactions as JSON.`}>
              <Button variant="outline" size="sm" onClick={exportJson}>
                Export
              </Button>
            </Row>
            <Row title="Demo data" description="Replace the ledger with a fresh demo dataset.">
              <Button variant="danger" size="sm" onClick={() => void resetDemo()}>
                Reset
              </Button>
            </Row>
            <div className="mt-4 flex items-center gap-3 rounded-[16px] border border-line-muted bg-canvas/60 p-4">
              <LogoMark size={36} className="text-fg" />
              <div className="text-xs text-fg-muted">
                <div className="flex items-baseline gap-2 text-fg"><Wordmark className="text-[15px]" /><span className="font-mono text-[11px] text-fg-muted">v0.1.0</span></div>
                Local-first finance. Provider logos are trademarks of their owners.
              </div>
            </div>
          </Card>
        </div>
      </div>
    </Page>
  )
}

function Row({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-6 border-b border-line-muted py-3.5 last:border-0">
      <div className="min-w-0">
        <div className="text-[13.5px] font-medium text-fg">{title}</div>
        <div className="mt-0.5 text-xs text-fg-muted">{description}</div>
      </div>
      {children}
    </div>
  )
}
