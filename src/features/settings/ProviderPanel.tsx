import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Field, SelectField } from '@/components/ui/Field'
import { Badge } from '@/components/ui/Controls'
import { ProviderLogo } from '@/components/ui/ProviderLogo'
import { IconCheck, IconExternal, IconKey, IconRetry, IconShield } from '@/components/icons'
import { Matrix } from '@/features/chat/MessageView'
import { aiApi, isTauri, openExternal, secretsApi } from '@/lib/api'
import type { Provider } from '@/lib/providers'
import { useSettings } from '@/store/settings'
import { cn, EASE } from '@/lib/cn'

type Test = { state: 'idle' } | { state: 'running' } | { state: 'ok'; ms: number; reply: string } | { state: 'fail'; message: string }

export function ProviderPanel({ provider, hasKey, onKeyChange }: { provider: Provider; hasKey: boolean; onKeyChange: () => void }) {
  const activeProvider = useSettings((s) => s.provider)
  const model = useSettings((s) => s.models[provider.id] ?? provider.models[0])
  const baseUrl = useSettings((s) => s.baseUrls[provider.id] ?? '')
  const set = useSettings((s) => s.set)
  const setModel = useSettings((s) => s.setModel)
  const setBaseUrl = useSettings((s) => s.setBaseUrl)

  const [key, setKey] = useState('')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [models, setModels] = useState<string[]>(provider.models)
  const [fetching, setFetching] = useState(false)
  const [test, setTest] = useState<Test>({ state: 'idle' })
  const [custom, setCustom] = useState('')

  useEffect(() => {
    setKey('')
    setMessage(null)
    setModels(provider.models)
    setTest({ state: 'idle' })
  }, [provider])

  const ready = hasKey || !provider.requiresKey
  const url = baseUrl || provider.baseUrl

  const save = async () => {
    if (!key.trim()) return
    setSaving(true)
    try {
      await secretsApi.save(provider.id, key)
      setKey('')
      setMessage(isTauri ? 'Saved to your system keychain.' : 'Preview only: keys are never stored in the browser build.')
      onKeyChange()
    } catch (e) {
      setMessage(String(e))
    } finally {
      setSaving(false)
    }
  }

  const fetchModels = async () => {
    setFetching(true)
    try {
      const list = await aiApi.listModels(provider.id, provider.wire, url, provider.requiresKey)
      if (list.length) setModels(Array.from(new Set([...provider.models, ...list])))
      setMessage(`Found ${list.length} models.`)
    } catch (e) {
      setMessage(String(e))
    } finally {
      setFetching(false)
    }
  }

  const runTest = async () => {
    setTest({ state: 'running' })
    const started = performance.now()
    let reply = ''
    let failure: string | null = null
    try {
      await aiApi.chat(
        { requestId: crypto.randomUUID(), provider: provider.id, wire: provider.wire, baseUrl: url, model, messages: [{ role: 'user', content: 'Reply with exactly: ready' }], maxTokens: 16, requiresKey: provider.requiresKey },
        (e) => {
          if (e.type === 'delta') reply += e.text
          if (e.type === 'error') failure = e.message
        },
      )
      if (failure) return setTest({ state: 'fail', message: failure })
      setTest(reply ? { state: 'ok', ms: Math.round(performance.now() - started), reply: reply.trim().slice(0, 40) } : { state: 'fail', message: 'Connected, but the model returned no text.' })
    } catch (e) {
      setTest({ state: 'fail', message: e instanceof Error ? e.message : String(e) })
    }
  }

  return (
    <motion.div key={provider.id} initial={{ opacity: 0, y: 8, filter: 'blur(6px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} transition={{ duration: 0.4, ease: EASE }} className="space-y-6">
      <header className="flex items-center gap-4">
        <ProviderLogo provider={provider} size={56} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-semibold tracking-tight text-fg">{provider.name}</h2>
            {ready ? <Badge tone="accent">{provider.requiresKey ? 'Key saved' : 'Local'}</Badge> : <Badge>No key</Badge>}
            {activeProvider === provider.id && <Badge>Default</Badge>}
          </div>
          <p className="mt-0.5 text-sm text-fg-muted">
            {provider.company} · <span className="font-mono text-xs">{provider.wire === 'openai' ? 'OpenAI-compatible API' : provider.wire === 'anthropic' ? 'Messages API' : 'Generative Language API'}</span>
          </p>
        </div>
        {activeProvider !== provider.id && (
          <Button variant="outline" size="sm" onClick={() => set({ provider: provider.id })}>
            Make default
          </Button>
        )}
      </header>

      {provider.requiresKey && (
        <section className="space-y-3">
          <div className="flex items-end gap-2">
            <Field
              className="flex-1"
              label={hasKey ? 'Replace API key' : 'API key'}
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={key}
              placeholder={provider.keyHint}
              onChange={(e) => setKey(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void save()}
            />
            <Button size="lg" className="h-[52px]" disabled={!key.trim() || saving} onClick={() => void save()}>
              <IconKey size={16} /> Save
            </Button>
          </div>
          <div className="flex items-center justify-between gap-4 text-xs text-fg-muted">
            <span className="flex items-center gap-1.5">
              <IconShield size={13} />
              Stored in your OS keychain. Buckstree's interface can write it but never read it back.
            </span>
            <span className="flex shrink-0 gap-3">
              {hasKey && (
                <button
                  className="cursor-pointer hover:text-expense"
                  onClick={async () => {
                    await secretsApi.remove(provider.id)
                    setMessage('Key removed.')
                    onKeyChange()
                  }}
                >
                  Remove key
                </button>
              )}
              <button className="flex cursor-pointer items-center gap-1 hover:text-fg" onClick={() => void openExternal(provider.keyUrl)}>
                Get a key <IconExternal size={12} />
              </button>
            </span>
          </div>
        </section>
      )}

      <section className="grid grid-cols-2 gap-3">
        <SelectField label="Model" value={model} onChange={(e) => setModel(provider.id, e.target.value)}>
          {Array.from(new Set([model, ...models])).map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </SelectField>
        <Field label="Base URL" value={baseUrl} placeholder={provider.baseUrl} onChange={(e) => setBaseUrl(provider.id, e.target.value)} />
        <Field
          className="col-span-2"
          label="Custom model id — press Enter to use"
          value={custom}
          spellCheck={false}
          onChange={(e) => setCustom(e.target.value)}
          onKeyDown={(e) => {
            const v = custom.trim()
            if (e.key === 'Enter' && v) {
              setModel(provider.id, v)
              setModels((m) => Array.from(new Set([v, ...m])))
              setCustom('')
            }
          }}
        />
      </section>

      <section className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" disabled={!isTauri || !ready || fetching} onClick={() => void fetchModels()}>
          <IconRetry size={14} className={cn(fetching && 'animate-spin')} /> Sync model list
        </Button>
        <Button variant="secondary" size="sm" disabled={!isTauri || !ready || test.state === 'running'} onClick={() => void runTest()}>
          Test connection
        </Button>
        {!isTauri && <span className="text-xs text-fg-disabled">Network calls run in the desktop app.</span>}
        <AnimatePresence mode="wait">
          <motion.span key={test.state} initial={{ opacity: 0, x: -4 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="flex items-center gap-2 text-xs">
            {test.state === 'running' && (
              <>
                <Matrix /> <span className="shimmer-text">Calling {provider.name}…</span>
              </>
            )}
            {test.state === 'ok' && (
              <span className="flex items-center gap-1.5 text-accent-text">
                <IconCheck size={14} /> Replied “{test.reply}” in {test.ms} ms
              </span>
            )}
            {test.state === 'fail' && <span className="text-expense">{test.message}</span>}
          </motion.span>
        </AnimatePresence>
      </section>

      <AnimatePresence>
        {message && (
          <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="text-xs text-fg-muted">
            {message}
          </motion.p>
        )}
      </AnimatePresence>
    </motion.div>
  )
}
