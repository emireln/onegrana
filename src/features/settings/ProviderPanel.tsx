import { useT } from '@/i18n'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { Select } from '@/components/ui/Select'
import { Badge } from '@/components/ui/Controls'
import { ProviderLogo } from '@/components/ui/ProviderLogo'
import { IconCheck, IconExternal, IconKey, IconRetry } from '@/components/icons'
import { Matrix } from '@/features/chat/MessageView'
import { aiApi, isTauri, openExternal, secretsApi } from '@/lib/api'
import type { Provider } from '@/lib/providers'
import { useSettings } from '@/store/settings'
import { resolveModel, useLocalModels } from '@/store/localModels'
import { cn, EASE } from '@/lib/cn'

type Test = { state: 'idle' } | { state: 'running' } | { state: 'ok'; ms: number; reply: string } | { state: 'fail'; message: string }

export function ProviderPanel({ provider, hasKey, onKeyChange }: { provider: Provider; hasKey: boolean; onKeyChange: () => void }) {
  const t = useT()
  const activeProvider = useSettings((s) => s.provider)
  const chosen = useSettings((s) => s.models[provider.id])
  const installed = useLocalModels((s) => s.lists[provider.id])
  const localStatus = useLocalModels((s) => s.status[provider.id] ?? 'idle')
  const detect = useLocalModels((s) => s.detect)
  const model = resolveModel(provider, chosen, installed)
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
  const activeIdRef = useRef(provider.id)
  activeIdRef.current = provider.id

  useEffect(() => {
    setKey('')
    setCustom('')
    setMessage(null)
    setModels(provider.models)
    setTest({ state: 'idle' })
    if (provider.local) void detect(provider, true)
  }, [provider, detect])

  const ready = hasKey || !provider.requiresKey
  const url = baseUrl || provider.baseUrl

  const save = async () => {
    if (!key.trim()) return
    setSaving(true)
    try {
      await secretsApi.save(provider.id, key)
      setKey('')
      setMessage(isTauri ? t('provider.savedKeychain') : t('provider.previewOnly'))
      onKeyChange()
    } catch (e) {
      setMessage(t.msg(String(e)))
    } finally {
      setSaving(false)
    }
  }

  const fetchModels = async () => {
    setFetching(true)
    try {
      if (provider.local) {
        const list = await detect(provider, true)
        setMessage(useLocalModels.getState().status[provider.id] === 'offline' ? null : t('provider.found', { count: list.length }))
        return
      }
      const list = await aiApi.listModels(provider.id, provider.wire, url, provider.requiresKey)
      if (list.length) setModels(Array.from(new Set([...provider.models, ...list])))
      setMessage(t('provider.found', { count: list.length }))
    } catch (e) {
      setMessage(t.msg(String(e)))
    } finally {
      setFetching(false)
    }
  }

  const runTest = async () => {
    const pid = provider.id
    setTest({ state: 'running' })
    const started = performance.now()
    let reply = ''
    let failure: string | null = null
    try {
      await aiApi.chat(
        { requestId: crypto.randomUUID(), provider: pid, wire: provider.wire, baseUrl: url, model, messages: [{ role: 'user', content: 'Reply with exactly: ready' }], maxTokens: 16, requiresKey: provider.requiresKey },
        (e) => {
          if (e.type === 'delta') reply += e.text
          if (e.type === 'error') failure = e.message
        },
      )
      if (activeIdRef.current !== pid) return
      if (failure) return setTest({ state: 'fail', message: t.msg(failure) })
      setTest(reply ? { state: 'ok', ms: Math.round(performance.now() - started), reply: reply.trim().slice(0, 40) } : { state: 'fail', message: t('provider.noText') })
    } catch (e) {
      if (activeIdRef.current !== pid) return
      setTest({ state: 'fail', message: t.msg(e instanceof Error ? e.message : String(e)) })
    }
  }

  return (
    <motion.div key={provider.id} initial={{ opacity: 0, y: 8, filter: 'blur(6px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} transition={{ duration: 0.4, ease: EASE }} className="space-y-6">
      <header className="flex items-center gap-4">
        <ProviderLogo provider={provider} size={56} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-semibold tracking-tight text-fg">{provider.name}</h2>
            {ready ? <Badge tone="accent">{provider.requiresKey ? t('provider.keySaved') : t('provider.local')}</Badge> : <Badge>{t('provider.noKey')}</Badge>}
            {activeProvider === provider.id && <Badge>{t('provider.default')}</Badge>}
          </div>
          <p className="mt-0.5 text-sm text-fg-muted">{provider.company === 'Local' ? t('provider.local') : provider.company}</p>
        </div>
        {activeProvider !== provider.id && (
          <Button variant="outline" size="sm" onClick={() => set({ provider: provider.id })}>
            {t('provider.makeDefault')}
          </Button>
        )}
      </header>

      {provider.requiresKey && (
        <section className="space-y-3">
          <div className="flex items-end gap-2">
            <Field
              className="flex-1"
              label={hasKey ? t('provider.replaceKey') : t('provider.apiKey')}
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={key}
              placeholder={provider.keyHint}
              onChange={(e) => setKey(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void save()}
            />
            <Button size="lg" className="h-[52px]" disabled={!key.trim() || saving} onClick={() => void save()}>
              <IconKey size={16} /> {t('common.save')}
            </Button>
          </div>
          <div className="flex items-center justify-end gap-4 text-xs text-fg-muted">
            <span className="flex shrink-0 gap-3">
              {hasKey && (
                <button
                  className="cursor-pointer hover:text-expense"
                  onClick={async () => {
                    try {
                      await secretsApi.remove(provider.id)
                      setMessage(t('provider.keyRemoved'))
                      onKeyChange()
                    } catch (e) {
                      setMessage(t.msg(String(e)))
                    }
                  }}
                >
                  {t('provider.removeKey')}
                </button>
              )}
              <button className="flex cursor-pointer items-center gap-1 hover:text-fg" onClick={() => void openExternal(provider.keyUrl)}>
                {t('provider.getKey')} <IconExternal size={12} />
              </button>
            </span>
          </div>
        </section>
      )}

      <section className="grid grid-cols-2 gap-3">
        {provider.local && !installed?.length ? (
          <LocalState status={localStatus} provider={provider} />
        ) : (
          <Select
            label={t('provider.model')}
            mono
            value={model}
            onChange={(m) => setModel(provider.id, m)}
            options={(provider.local ? installed ?? [] : Array.from(new Set([model, ...models]))).map((m) => ({ value: m, label: m }))}
          />
        )}
        <Field label={t('provider.baseUrl')} value={baseUrl} placeholder={provider.baseUrl} onChange={(e) => setBaseUrl(provider.id, e.target.value)} />
        {!provider.local && <Field
          className="col-span-2"
          label={t('provider.customModel')}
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
        />}
      </section>

      <section className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" disabled={(!isTauri && !provider.local) || !ready || fetching || localStatus === 'loading'} onClick={() => void fetchModels()}>
          <IconRetry size={14} className={cn((fetching || localStatus === 'loading') && 'animate-spin')} /> {provider.local ? t('provider.detect') : t('provider.sync')}
        </Button>
        <Button variant="secondary" size="sm" disabled={!isTauri || !ready || !model || test.state === 'running'} onClick={() => void runTest()}>
          {t('provider.test')}
        </Button>
        <AnimatePresence mode="wait">
          <motion.span key={test.state} initial={{ opacity: 0, x: -4 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="flex items-center gap-2 text-xs">
            {test.state === 'running' && (
              <>
                <Matrix /> <span className="shimmer-text">{t('provider.calling', { name: provider.name })}</span>
              </>
            )}
            {test.state === 'ok' && (
              <span className="flex items-center gap-1.5 text-accent-text">
                <IconCheck size={14} /> {t('provider.replied', { reply: test.reply, ms: test.ms })}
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

/** Ollama with nothing to pick: still looking, not running, or no models pulled yet */
function LocalState({ status, provider }: { status: string; provider: Provider }) {
  const t = useT()
  const offline = status === 'offline'
  return (
    <div className="flex min-h-[52px] items-center justify-between gap-3 rounded-[14px] border border-dashed border-line-strong px-4 text-sm">
      <span className={cn('text-fg-muted', status === 'loading' || status === 'idle' ? 'shimmer-text' : '')}>
        {status === 'loading' || status === 'idle' ? t('provider.detecting') : offline ? t('provider.localOffline', { name: provider.name }) : t('provider.localEmpty', { name: provider.name })}
      </span>
      {(offline || status === 'ready') && (
        <button className="flex shrink-0 cursor-pointer items-center gap-1 text-xs text-fg-muted hover:text-fg" onClick={() => void openExternal(offline ? provider.keyUrl : 'https://ollama.com/search')}>
          {offline ? t('provider.localDownload', { name: provider.name }) : t('provider.localBrowse')} <IconExternal size={12} />
        </button>
      )}
    </div>
  )
}
