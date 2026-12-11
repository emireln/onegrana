import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Mascot, MASCOT_NAME } from '@/components/mascot'
import { IconPlus, IconTrash } from '@/components/icons'
import { Composer } from '@/features/chat/Composer'
import { AssistantMessage, UserBubble } from '@/features/chat/MessageView'
import { useChat } from '@/store/chat'
import { secretsApi, isTauri } from '@/lib/api'
import { PROVIDERS } from '@/lib/providers'
import { cn, EASE } from '@/lib/cn'

const SUGGESTIONS = [
  { title: 'X-ray this month', prompt: 'Do an X-ray of my month and point out what broke from my usual pattern.' },
  { title: 'Subscriptions audit', prompt: 'List my recurring subscriptions and what they cost me per year.' },
  { title: 'Budget check-in', prompt: 'How are my budgets doing? Which ones should I slow down on this week?' },
  { title: 'Where can I save?', prompt: 'Looking at the last 3 months, where could I realistically save $300 a month?' },
]

export function AssistantPage() {
  const threads = useChat((s) => s.threads)
  const activeId = useChat((s) => s.activeId)
  const open = useChat((s) => s.open)
  const remove = useChat((s) => s.remove)
  const send = useChat((s) => s.send)
  const retry = useChat((s) => s.retry)
  const draft = useChat((s) => s.draft)
  const [keyStatus, setKeyStatus] = useState<Record<string, boolean>>({})
  const thread = threads.find((t) => t.id === activeId) ?? null

  useEffect(() => {
    void secretsApi.status(PROVIDERS.map((p) => p.id)).then(setKeyStatus)
  }, [])

  // Follow the stream unless the reader has scrolled up
  const scroller = useRef<HTMLDivElement>(null)
  const pinned = useRef(true)
  const lastContent = thread?.messages[thread.messages.length - 1]
  useLayoutEffect(() => {
    const el = scroller.current
    if (el && pinned.current) el.scrollTop = el.scrollHeight
  }, [lastContent?.content, lastContent?.steps?.length, thread?.messages.length, activeId])

  return (
    <div className="flex h-full">
      <aside className="flex w-60 shrink-0 flex-col border-r border-line-muted">
        <div className="flex items-center justify-between px-4 pt-7 pb-3">
          <span className="label-caps">Conversations</span>
          <button onClick={() => open(null)} aria-label="New conversation" className="grid size-7 cursor-pointer place-items-center rounded-full text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg">
            <IconPlus size={15} />
          </button>
        </div>
        <ul className="flex-1 space-y-0.5 overflow-y-auto px-2 pb-4">
          <AnimatePresence initial={false}>
            {threads.map((t) => (
              <motion.li key={t.id} layout initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, height: 0 }} className="group relative">
                <button
                  onClick={() => open(t.id)}
                  className={cn('w-full cursor-pointer truncate rounded-xl py-2 pr-8 pl-3 text-left text-[13px] transition-colors', t.id === activeId ? 'bg-surface-hover text-fg' : 'text-fg-muted hover:bg-surface hover:text-fg-subtle')}
                >
                  {t.title}
                </button>
                <button onClick={() => remove(t.id)} aria-label="Delete conversation" className="absolute top-1/2 right-1.5 grid size-6 -translate-y-1/2 cursor-pointer place-items-center rounded-full text-fg-muted opacity-0 transition-opacity group-hover:opacity-100 hover:text-expense">
                  <IconTrash size={13} />
                </button>
              </motion.li>
            ))}
          </AnimatePresence>
          {!threads.length && <li className="px-3 py-2 text-xs text-fg-disabled">Your questions will live here.</li>}
        </ul>
      </aside>

      <div className="relative flex min-w-0 flex-1 flex-col">
        <AnimatePresence mode="wait" initial={false}>
          {!thread ? (
            <motion.div key="empty" className="flex flex-1 flex-col items-center justify-center px-8 pb-24" exit={{ opacity: 0, y: -10, filter: 'blur(6px)', transition: { duration: 0.2 } }}>
              <motion.div initial={{ opacity: 0, scale: 0.6, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 180, damping: 14 }}>
                <Mascot size={176} mood={draft.trim() ? 'happy' : 'idle'} />
              </motion.div>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.35 }} className="font-display -mt-1 text-[13px] font-medium tracking-[0.02em] text-accent-text">
                Hi, I'm {MASCOT_NAME}
              </motion.div>
              <motion.h1 initial={{ opacity: 0, y: 10, filter: 'blur(8px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} transition={{ delay: 0.5, duration: 0.6, ease: EASE }} className="mt-3 text-center text-[30px] font-semibold tracking-[-0.03em] text-fg">
                What do you want to know about your money?
              </motion.h1>
              <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.7 }} className="mt-2 text-sm text-fg-muted">
                Answers come from your own ledger, with the model and key you choose.
                {!isTauri && <span className="text-fg-disabled"> Browser preview runs in demo mode.</span>}
              </motion.p>
              <div className="mt-8 w-full max-w-[680px]">
                <Composer autoFocus keyStatus={keyStatus} />
                <div className="mt-4 grid grid-cols-2 gap-2">
                  {SUGGESTIONS.map((s, i) => (
                    <motion.button
                      key={s.title}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.8 + i * 0.06, duration: 0.4, ease: EASE }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => void send(s.prompt)}
                      className="cursor-pointer rounded-[18px] border border-line-muted bg-surface/50 px-4 py-3 text-left transition-colors hover:border-line hover:bg-surface"
                    >
                      <div className="text-[13px] font-medium text-fg">{s.title}</div>
                      <div className="mt-0.5 line-clamp-1 text-xs text-fg-muted">{s.prompt}</div>
                    </motion.button>
                  ))}
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.div key={thread.id} className="flex min-h-0 flex-1 flex-col" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
              <div
                ref={scroller}
                onScroll={(e) => {
                  const el = e.currentTarget
                  pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
                }}
                className="flex-1 overflow-y-auto"
              >
                <div className="mx-auto max-w-[720px] space-y-8 px-8 pt-10 pb-40">
                  {thread.messages.map((m, i) =>
                    m.role === 'user' ? <UserBubble key={m.id} m={m} /> : <AssistantMessage key={m.id} m={m} last={i === thread.messages.length - 1} onRetry={() => void retry()} />,
                  )}
                </div>
              </div>
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-canvas via-canvas/90 to-transparent px-8 pt-10 pb-6">
                <div className="pointer-events-auto mx-auto max-w-[720px]">
                  <Composer autoFocus keyStatus={keyStatus} />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
