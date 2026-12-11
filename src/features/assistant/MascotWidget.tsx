import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { IconArrowUpRight, IconClose, IconPlus } from '@/components/icons'
import { Mascot, MASCOT_NAME } from '@/components/mascot'
import { Composer } from '@/features/chat/Composer'
import { AssistantMessage, UserBubble } from '@/features/chat/MessageView'
import { useT, type TKey } from '@/i18n'
import { secretsApi } from '@/lib/api'
import { EASE } from '@/lib/cn'
import { PROVIDERS } from '@/lib/providers'
import { useChat, type ScreenContext } from '@/store/chat'
import { useSettings } from '@/store/settings'

const SCREENS: Record<string, TKey> = {
  '': 'nav.overview',
  transactions: 'nav.transactions',
  accounts: 'nav.accounts',
  budgets: 'nav.budgets',
  reports: 'nav.reports',
  settings: 'nav.settings',
}

const BLOCKS = new Set(['DIV', 'P', 'LI', 'TR', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'TABLE'])

/**
 * Visible text of the page as a person would read it. Rolling numbers expose
 * their value through aria-label and hide their digit reels, so hidden
 * subtrees are skipped and labels stand in for them.
 */
function readScreen(root: Element, limit = 6000): string {
  let out = ''
  const walk = (node: Node) => {
    if (out.length > limit) return
    if (node.nodeType === Node.TEXT_NODE) {
      out += node.textContent ?? ''
      return
    }
    if (!(node instanceof HTMLElement || node instanceof SVGElement)) return
    if (node.getAttribute('aria-hidden') === 'true' || node.hasAttribute('data-screen-skip') || node.tagName === 'svg' || node.tagName === 'SCRIPT') return
    if (node instanceof HTMLElement && node.offsetParent === null && getComputedStyle(node).position !== 'fixed') return
    const label = node.getAttribute('aria-label')
    const kids = [...node.children]
    if (label && kids.length && kids.every((k) => k.getAttribute('aria-hidden') === 'true')) {
      out += label
      return
    }
    const block = BLOCKS.has(node.tagName)
    if (block) out += '\n'
    node.childNodes.forEach(walk)
    if (block) out += '\n'
    else if (node.tagName === 'SPAN' || node.tagName === 'BUTTON' || node.tagName === 'TD') out += ' '
  }
  walk(root)
  return out
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
    .slice(0, limit)
}

/** Tri floating at the bottom right; poke it to ask about the current screen. */
export function MascotWidget() {
  const t = useT()
  const enabled = useSettings((s) => s.mascotWidget)
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const inflight = useChat((s) => s.inflight)
  const draft = useChat((s) => s.draft)
  const section = pathname.split('/')[1] ?? ''
  const screenKey = SCREENS[section]

  const context = useCallback((): ScreenContext | undefined => {
    const main = document.querySelector('main')
    if (!main || !screenKey) return undefined
    return { name: t(screenKey), text: readScreen(main) }
  }, [screenKey, t])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  // The Assistant page already has Tri front and centre
  if (!enabled || section === 'assistant') return null

  return (
    <div data-screen-skip className="pointer-events-none fixed right-4 bottom-3 z-40 flex flex-col items-end">
      <AnimatePresence>
        {open && (
          <ChatPanel
            key="panel"
            screen={screenKey ? t(screenKey) : null}
            context={context}
            onClose={() => setOpen(false)}
            onExpand={() => {
              setOpen(false)
              navigate('/assistant')
            }}
          />
        )}
      </AnimatePresence>
      <motion.div
        className="pointer-events-auto"
        data-tour="widget"
        initial={{ opacity: 0, scale: 0.4, y: 30 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 220, damping: 16, delay: 0.4 }}
        aria-label={MASCOT_NAME}
        title={MASCOT_NAME}
      >
        <Mascot size={104} mood={inflight ? 'thinking' : open || draft.trim() ? 'happy' : 'idle'} onActivate={() => setOpen((o) => !o)} />
      </motion.div>
    </div>
  )
}

function ChatPanel({ screen, context, onClose, onExpand }: { screen: string | null; context: () => ScreenContext | undefined; onClose: () => void; onExpand: () => void }) {
  const t = useT()
  const threads = useChat((s) => s.threads)
  const activeId = useChat((s) => s.activeId)
  const openThread = useChat((s) => s.open)
  const retry = useChat((s) => s.retry)
  const thread = threads.find((th) => th.id === activeId) ?? null
  const [keyStatus, setKeyStatus] = useState<Record<string, boolean>>({})
  const scroller = useRef<HTMLDivElement>(null)
  const last = thread?.messages[thread.messages.length - 1]

  useEffect(() => {
    void secretsApi.status(PROVIDERS.map((p) => p.id)).then(setKeyStatus)
  }, [])

  useLayoutEffect(() => {
    const el = scroller.current
    if (el) el.scrollTop = el.scrollHeight
  }, [last?.content, last?.steps?.length, thread?.messages.length])

  return (
    <motion.section
      role="dialog"
      aria-label={MASCOT_NAME}
      initial={{ opacity: 0, y: 24, scale: 0.92, filter: 'blur(6px)' }}
      animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
      exit={{ opacity: 0, y: 16, scale: 0.94, filter: 'blur(4px)', transition: { duration: 0.18 } }}
      transition={{ duration: 0.4, ease: EASE }}
      style={{ transformOrigin: 'bottom right' }}
      className="pointer-events-auto mr-3 -mb-2 flex h-[min(560px,calc(100vh-150px))] w-[400px] flex-col overflow-hidden rounded-[26px] border border-line bg-canvas/95 shadow-[var(--shadow-pop)] backdrop-blur-2xl"
    >
      <header className="flex items-center gap-2 border-b border-line-muted py-2.5 pr-2.5 pl-4">
        <span className="font-display text-[14px] font-semibold tracking-[-0.01em] text-fg">{MASCOT_NAME}</span>
        {screen && <span className="truncate rounded-full border border-line-muted bg-surface px-2 py-0.5 text-[11px] text-fg-muted">{screen}</span>}
        <span className="flex-1" />
        <HeaderButton label={t('assistant.new')} onClick={() => openThread(null)}>
          <IconPlus size={15} />
        </HeaderButton>
        <HeaderButton label={t('widget.expand')} onClick={onExpand}>
          <IconArrowUpRight size={15} />
        </HeaderButton>
        <HeaderButton label={t('common.close')} onClick={onClose}>
          <IconClose size={14} />
        </HeaderButton>
      </header>

      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto">
        {thread ? (
          <div className="space-y-6 px-4 pt-5 pb-4 text-[14px]">
            {thread.messages.map((m, i) =>
              m.role === 'user' ? <UserBubble key={m.id} m={m} /> : <AssistantMessage key={m.id} m={m} last={i === thread.messages.length - 1} onRetry={() => void retry()} />,
            )}
          </div>
        ) : (
          <div className="grid h-full place-items-center px-8 text-center">
            <h2 className="text-[19px] font-semibold tracking-[-0.02em] text-fg">{screen ? t('widget.askScreen', { screen }) : t('assistant.question')}</h2>
          </div>
        )}
      </div>

      <div className="p-2.5 pt-0">
        <Composer autoFocus compact keyStatus={keyStatus} context={context} />
      </div>
    </motion.section>
  )
}

function HeaderButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-label={label} title={label} className="grid size-8 cursor-pointer place-items-center rounded-full text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg">
      {children}
    </button>
  )
}
