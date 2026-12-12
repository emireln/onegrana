import { useT } from '@/i18n'
import { motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { IconArrowUp, IconCheck, IconChevronDown, IconStop } from '@/components/icons'
import { Popover } from '@/components/ui/Controls'
import { ProviderLogo } from '@/components/ui/ProviderLogo'
import { PROVIDERS, providerById } from '@/lib/providers'
import { useSettings } from '@/store/settings'
import { modelOptions, resolveModel, useLocalModels } from '@/store/localModels'
import { useChat, type ScreenContext } from '@/store/chat'
import { cn } from '@/lib/cn'

interface ComposerProps {
  autoFocus?: boolean
  keyStatus: Record<string, boolean>
  /** Called at send time; attaches what's on screen to the question */
  context?: () => ScreenContext | undefined
  compact?: boolean
}

export function Composer({ autoFocus, keyStatus, context, compact }: ComposerProps) {
  const t = useT()
  const draft = useChat((s) => s.draft)
  const setDraft = useChat((s) => s.setDraft)
  const send = useChat((s) => s.send)
  const stop = useChat((s) => s.stop)
  const inflight = useChat((s) => s.inflight)
  const ref = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = '0px'
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`
    el.style.overflowY = el.scrollHeight > 220 ? 'auto' : 'hidden'
  }, [draft])

  useEffect(() => {
    if (autoFocus) ref.current?.focus()
  }, [autoFocus])

  const canSend = draft.trim().length > 0 && !inflight

  return (
    <motion.div
      layout
      className={cn('glass p-2 shadow-[var(--shadow-pop)] transition-colors focus-within:border-line-strong', compact ? 'rounded-[22px]' : 'rounded-[28px]')}
      style={{ backdropFilter: 'blur(40px) saturate(1.4)' }}
    >
      <textarea
        ref={ref}
        rows={1}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            if (canSend) void send(draft, { screen: context?.() })
          }
        }}
        placeholder={t('composer.placeholder')}
        className={cn('block max-h-[220px] w-full resize-none bg-transparent px-4 pt-3 pb-2 leading-relaxed text-fg outline-none placeholder:text-fg-disabled', compact ? 'text-[14px]' : 'text-[15px]')}
      />
      <div className="flex items-center justify-between gap-2 px-1 pb-0.5">
        <ModelPicker keyStatus={keyStatus} />
        {inflight ? (
          <motion.button
            key="stop"
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            whileTap={{ scale: 0.92 }}
            onClick={stop}
            aria-label={t('composer.stop')}
            className="grid size-9 cursor-pointer place-items-center rounded-full bg-primary text-primary-fg"
          >
            <IconStop size={14} />
          </motion.button>
        ) : (
          <motion.button
            key="send"
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            whileTap={{ scale: 0.92 }}
            disabled={!canSend}
            onClick={() => void send(draft, { screen: context?.() })}
            aria-label={t('composer.send')}
            className={cn('grid size-9 cursor-pointer place-items-center rounded-full transition-colors', canSend ? 'bg-primary text-primary-fg' : 'bg-surface-pressed text-fg-disabled')}
          >
            <IconArrowUp size={17} strokeWidth={2} />
          </motion.button>
        )}
      </div>
    </motion.div>
  )
}

function ModelPicker({ keyStatus }: { keyStatus: Record<string, boolean> }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const providerId = useSettings((s) => s.provider)
  const models = useSettings((s) => s.models)
  const set = useSettings((s) => s.set)
  const setModel = useSettings((s) => s.setModel)
  const provider = providerById(providerId)
  const [browse, setBrowse] = useState(providerId)
  const browsing = providerById(browse)
  const installed = useLocalModels((s) => s.lists)
  const detect = useLocalModels((s) => s.detect)
  const current = (p: typeof provider) => resolveModel(p, models[p.id], installed[p.id])

  // Local runtimes: read what is installed when they are shown
  useEffect(() => {
    if (provider.local) void detect(provider)
  }, [provider, detect])
  useEffect(() => {
    if (open && browsing.local) void detect(browsing)
  }, [open, browsing, detect])
  const browsingList = modelOptions(browsing, installed[browsing.id])

  return (
    <Popover
      open={open}
      onClose={() => setOpen(false)}
      side="top"
      className="w-[420px] flex-row gap-1.5"
      anchor={
        <button
          onClick={() => {
            setBrowse(providerId)
            setOpen(!open)
          }}
          className="flex h-9 cursor-pointer items-center gap-2 rounded-full pr-3 pl-1.5 text-[13px] text-fg-subtle transition-colors hover:bg-surface-hover"
        >
          <ProviderLogo provider={provider} size={24} />
          <span className="max-w-48 truncate">{current(provider) || provider.name}</span>
          <IconChevronDown size={14} className={cn('text-fg-muted transition-transform', open && 'rotate-180')} />
        </button>
      }
    >
      <ul className="min-h-0 w-44 shrink-0 overflow-y-auto border-r border-line pr-1.5">
        {PROVIDERS.map((p) => (
          <li key={p.id}>
            <button
              onPointerEnter={() => setBrowse(p.id)}
              onClick={() => setBrowse(p.id)}
              className={cn('flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2 py-1.5 text-left text-[13px] transition-colors', browse === p.id ? 'bg-surface-hover text-fg' : 'text-fg-subtle')}
            >
              <ProviderLogo provider={p} size={24} />
              <span className="flex-1 truncate">{p.name}</span>
              {(p.local ? !!installed[p.id]?.length : keyStatus[p.id] || !p.requiresKey) && (
                <span className="size-1.5 rounded-full bg-accent" title={p.requiresKey ? t('provider.keySaved') : t('provider.local')} />
              )}
            </button>
          </li>
        ))}
      </ul>
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
        <div className="px-2 pt-1.5 pb-1">
          <div className="label-caps">{browsing.company === 'Local' ? t('provider.local') : browsing.company}</div>
        </div>
        <ul>
          {(browsing.local ? browsingList : Array.from(new Set([models[browsing.id], ...browsingList].filter(Boolean)))).map((m) => {
            const active = providerId === browsing.id && current(browsing) === m
            return (
              <li key={m}>
                <button
                  onClick={() => {
                    set({ provider: browsing.id })
                    setModel(browsing.id, m)
                    setOpen(false)
                  }}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-2 py-2 text-left font-mono text-[12px] text-fg-subtle transition-colors hover:bg-surface-hover hover:text-fg"
                >
                  <span className="flex-1 truncate">{m}</span>
                  {active && <IconCheck size={14} className="text-accent-text" />}
                </button>
              </li>
            )
          })}
        </ul>
        {browsing.local && installed[browsing.id] && !browsingList.length && (
          <Link to="/settings" onClick={() => setOpen(false)} className="mx-2 mt-2 block rounded-xl border border-dashed border-line-strong px-3 py-2 text-xs text-fg-muted hover:text-fg">
            {t('composer.noLocalModels', { name: browsing.name })}
          </Link>
        )}
        {!keyStatus[browsing.id] && browsing.requiresKey && (
          <Link to="/settings" onClick={() => setOpen(false)} className="mx-2 mt-2 block rounded-xl border border-dashed border-line-strong px-3 py-2 text-xs text-fg-muted hover:text-fg">
            {t('composer.addKey', { name: browsing.name })}
          </Link>
        )}
      </div>
    </Popover>
  )
}
