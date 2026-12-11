import { useT } from '@/i18n'
import { AnimatePresence, motion } from 'motion/react'
import { memo, useState } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Link } from 'react-router'
import { IconCheck, IconChevronDown, IconCopy, IconInfo, IconRetry } from '@/components/icons'
import { MASCOT_NAME, TriAvatar } from '@/components/mascot'
import { Tooltip } from '@/components/ui/Controls'
import { providerById } from '@/lib/providers'
import type { Message } from '@/store/chat'
import { cn, EASE } from '@/lib/cn'

export function Matrix() {
  // 4×4 dots; delays sweep diagonally so the pulse reads as motion
  return (
    <span className="matrix" aria-hidden>
      {Array.from({ length: 16 }, (_, i) => (
        <i key={i} style={{ animationDelay: `${((i % 4) + Math.floor(i / 4)) * 90}ms` }} />
      ))}
    </span>
  )
}

export function UserBubble({ m }: { m: Message }) {
  return (
    <motion.div initial={{ opacity: 0, y: 12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.35, ease: EASE }} className="flex justify-end">
      <div className="selectable max-w-[78%] rounded-[22px] rounded-br-[8px] bg-surface-hover px-4.5 py-3 text-[15px] leading-relaxed whitespace-pre-wrap text-fg">{m.content}</div>
    </motion.div>
  )
}

const Markdownish = memo(function Markdownish({ text }: { text: string }) {
  return <Markdown remarkPlugins={[remarkGfm]}>{text}</Markdown>
})

export function AssistantMessage({ m, last, onRetry }: { m: Message; last: boolean; onRetry: () => void }) {
  const t = useT()
  const provider = providerById(m.provider ?? 'openai')
  const working = m.status === 'thinking' || m.status === 'streaming'
  const [stepsOpen, setStepsOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const showSteps = m.status === 'thinking' || stepsOpen

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: EASE }} className="group">
      <div className="mb-2.5 flex items-center gap-2.5">
        <TriAvatar size={30} mood={working ? 'thinking' : 'idle'} />
        <span className="font-display text-[13px] font-semibold tracking-[-0.01em] text-fg">{MASCOT_NAME}</span>
        {m.status === 'thinking' ? (
          <span className="flex items-center gap-2">
            <Matrix />
            <span className="shimmer-text text-[13px] font-medium">{t('msg.thinking')}</span>
          </span>
        ) : (
          (m.steps?.length ?? 0) > 0 && (
            <button onClick={() => setStepsOpen(!stepsOpen)} className="flex cursor-pointer items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[11px] text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg-subtle">
              {t('msg.steps', { count: m.steps!.length })}{m.durationMs ? ` · ${(m.durationMs / 1000).toFixed(1)}s` : ''}
              <IconChevronDown size={12} className={cn('transition-transform', stepsOpen && 'rotate-180')} />
            </button>
          )
        )}
      </div>

      <AnimatePresence initial={false}>
        {showSteps && (m.steps?.length ?? 0) > 0 && (
          <motion.ol initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: EASE }} className="relative mb-3 ml-[12px] overflow-hidden border-l border-line pl-5">
            {m.steps!.map((s, i) => (
              <motion.li key={i} initial={{ opacity: 0, x: -6, filter: 'blur(3px)' }} animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }} transition={{ duration: 0.3 }} className="relative py-1.5">
                <span className="absolute top-[11px] -left-[25px] grid size-[9px] place-items-center rounded-full bg-canvas">
                  <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }} className="size-[7px] rotate-45 rounded-[1px] bg-accent" />
                </span>
                <div className="text-[13px] text-fg-subtle">{t.msg(s.label, s.vars)}</div>
                {s.detail && <div className="text-xs text-fg-muted">{t.msg(s.detail, s.detailVars)}</div>}
              </motion.li>
            ))}
          </motion.ol>
        )}
      </AnimatePresence>

      {m.content && (
        <div className={cn('md selectable', m.status === 'streaming' && 'streaming')}>
          <Markdownish text={m.content} />
        </div>
      )}

      {m.status === 'error' && (
        <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="mt-1 flex items-start gap-3 rounded-[16px] border border-expense/25 bg-expense/8 px-4 py-3 text-[13px]">
          <IconInfo size={16} className="mt-0.5 shrink-0 text-expense" />
          <div className="min-w-0 flex-1">
            <div className="font-medium text-fg">{t('msg.cantReach', { name: MASCOT_NAME, provider: provider.name })}</div>
            <div className="mt-0.5 break-words text-fg-muted">{t.msg(m.error ?? '')}</div>
            <div className="mt-2 flex gap-3">
              <button onClick={onRetry} className="cursor-pointer text-fg underline-offset-4 hover:underline">
                {t('msg.retry')}
              </button>
              <Link to="/settings" className="text-fg-muted underline-offset-4 hover:text-fg hover:underline">
                {t('msg.checkSettings')}
              </Link>
            </div>
          </div>
        </motion.div>
      )}

      {m.status === 'stopped' && <div className="mt-2 font-mono text-[11px] text-fg-muted">{t('msg.stopped')}</div>}

      {!working && m.status !== 'error' && m.content && (
        <div className={cn('mt-2 -ml-1.5 flex gap-0.5 transition-opacity', last ? 'opacity-100' : 'opacity-0 group-hover:opacity-100')}>
          <Tooltip label={copied ? t('common.copied') : t('common.copy')} side="bottom">
            <button
              onClick={() => {
                void navigator.clipboard.writeText(m.content)
                setCopied(true)
                setTimeout(() => setCopied(false), 1400)
              }}
              className="grid size-8 cursor-pointer place-items-center rounded-full text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg"
              aria-label={t('msg.copyAnswer')}
            >
              {copied ? <IconCheck size={15} /> : <IconCopy size={15} />}
            </button>
          </Tooltip>
          {last && (
            <Tooltip label={t('msg.regenerate')} side="bottom">
              <button onClick={onRetry} className="grid size-8 cursor-pointer place-items-center rounded-full text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg" aria-label={t('msg.regenerateAnswer')}>
                <IconRetry size={15} />
              </button>
            </Tooltip>
          )}
        </div>
      )}
    </motion.div>
  )
}
