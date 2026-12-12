import { localizeSnapshot } from '@/lib/starter'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { aiApi, isTauri } from '@/lib/api'
import { buildContext } from '@/lib/ai/context'
import { demoAnswer, streamDemo } from '@/lib/ai/demo'
import { buildIndex } from '@/lib/aggregates'
import { providerById } from '@/lib/providers'
import { useLedger } from './ledger'
import { currentModel } from './localModels'
import { useSettings } from './settings'

/** Label and detail are i18n keys (older chats stored plain English, shown as-is). */
export interface Step {
  label: string
  vars?: Record<string, number | string>
  detail?: string
  detailVars?: Record<string, number | string>
}

/** What the user was looking at when they asked from the mascot widget. */
export interface ScreenContext {
  /** Screen name in the app's language, e.g. "Transactions" */
  name: string
  /** Visible text of the page, trimmed */
  text: string
}

export interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  createdAt: number
  status?: 'thinking' | 'streaming' | 'done' | 'stopped' | 'error'
  provider?: string
  model?: string
  steps?: Step[]
  error?: string
  durationMs?: number
  screen?: ScreenContext
}

export interface Thread {
  id: string
  title: string
  updatedAt: number
  messages: Message[]
}

interface ChatState {
  /** Local profile these threads belong to */
  owner: string | null
  threads: Thread[]
  activeId: string | null
  inflight: string | null
  draft: string
  setDraft: (text: string) => void
  open: (id: string | null) => void
  remove: (id: string) => void
  send: (text: string, opts?: { screen?: ScreenContext }) => Promise<void>
  stop: () => void
  retry: () => Promise<void>
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let demoSignal = { stopped: false }

export const useChat = create<ChatState>()(
  persist(
    (set, get) => {
      const patchMessage = (threadId: string, messageId: string, patch: (m: Message) => Partial<Message>) =>
        set((s) => ({
          threads: s.threads.map((t) =>
            t.id !== threadId ? t : { ...t, updatedAt: Date.now(), messages: t.messages.map((m) => (m.id === messageId ? { ...m, ...patch(m) } : m)) },
          ),
        }))

      const run = async (threadId: string) => {
        const thread = get().threads.find((t) => t.id === threadId)
        const snapshot = useLedger.getState().snapshot
        if (!thread || !snapshot) return
        const settings = useSettings.getState()
        const provider = providerById(settings.provider)
        const history = thread.messages.filter((m) => m.status !== 'error' && m.content.trim()).map((m) => ({ role: m.role, content: m.content }))
        const assistantId = crypto.randomUUID()
        const started = performance.now()
        const signal = { stopped: false }
        demoSignal = signal

        set((s) => ({
          inflight: assistantId,
          threads: s.threads.map((t) =>
            t.id !== threadId
              ? t
              : { ...t, updatedAt: Date.now(), messages: [...t.messages, { id: assistantId, role: 'assistant', content: '', createdAt: Date.now(), status: 'thinking', provider: provider.id, steps: [] }] },
          ),
        }))
        const addStep = (step: Step) => patchMessage(threadId, assistantId, (m) => ({ steps: [...(m.steps ?? []), step] }))
        const finish = (patch: Partial<Message>) => {
          patchMessage(threadId, assistantId, () => ({ durationMs: Math.round(performance.now() - started), ...patch }))
          set((s) => (s.inflight === assistantId ? { inflight: null } : s))
        }

        const model = await currentModel(provider)
        if (signal.stopped) return finish({ status: 'stopped' })
        if (model) patchMessage(threadId, assistantId, () => ({ model }))

        const idx = buildIndex(localizeSnapshot(snapshot, settings.locale))
        const ctx = buildContext(idx)
        const screen = [...thread.messages].reverse().find((m) => m.role === 'user')?.screen
        const system = screen
          ? `${ctx.system}\n\n## What the user is looking at\nThey asked this from the "${screen.name}" screen of the app. Its visible text (may be partial):\n\n"""\n${screen.text}\n"""\n\nWhen they say "this", "here" or "this screen", they mean what is above.`
          : ctx.system
        await wait(260)
        if (signal.stopped) return finish({ status: 'stopped' })
        addStep({ label: 'chat.step.read', vars: { count: ctx.transactionCount }, detail: 'chat.step.readDetail', detailVars: { count: ctx.accountCount } })
        await wait(260)
        if (signal.stopped) return finish({ status: 'stopped' })
        addStep({ label: 'chat.step.compare', detail: 'chat.step.compareDetail' })
        await wait(200)
        if (signal.stopped) return finish({ status: 'stopped' })
        addStep({ label: 'chat.step.write', detail: isTauri ? undefined : 'chat.step.demo' })

        let gotText = false
        const onDelta = (text: string) => {
          gotText = true
          patchMessage(threadId, assistantId, (m) => ({ status: 'streaming', content: m.content + text }))
        }

        if (!isTauri) {
          const lastQuestion = [...history].reverse().find((h) => h.role === 'user')?.content ?? ''
          await streamDemo(demoAnswer(idx, lastQuestion), onDelta, signal)
          finish({ status: signal.stopped ? 'stopped' : 'done' })
          return
        }

        if (!model) return finish({ status: 'error', error: 'ai.err.noLocalModel' })
        try {
          await aiApi.chat(
            {
              requestId: assistantId,
              provider: provider.id,
              wire: provider.wire,
              baseUrl: settings.baseUrls[provider.id] || provider.baseUrl,
              model,
              system,
              messages: history,
              maxTokens: 4096,
              requiresKey: provider.requiresKey,
            },
            (event) => {
              if (event.type === 'delta') onDelta(event.text)
              else if (event.type === 'done') finish({ status: event.finishReason === 'cancelled' ? 'stopped' : 'done' })
              else if (event.type === 'error') finish({ status: 'error', error: event.message })
            },
          )
        } catch (e) {
          finish({ status: 'error', error: String(e) })
        }
        if (get().inflight === assistantId) finish({ status: gotText ? 'done' : 'error', error: gotText ? undefined : 'chat.err.noReply' })
      }

      return {
        owner: null,
        threads: [],
        activeId: null,
        inflight: null,
        draft: '',
        setDraft: (draft) => set({ draft }),
        open: (activeId) => set({ activeId }),
        remove: (id) => set((s) => ({ threads: s.threads.filter((t) => t.id !== id), activeId: s.activeId === id ? null : s.activeId })),
        send: async (text, opts) => {
          const content = text.trim()
          if (!content || get().inflight) return
          let threadId = get().activeId
          const message: Message = { id: crypto.randomUUID(), role: 'user', content, createdAt: Date.now(), ...(opts?.screen ? { screen: opts.screen } : {}) }
          if (!threadId || !get().threads.some((t) => t.id === threadId)) {
            threadId = crypto.randomUUID()
            const title = content.length > 48 ? `${content.slice(0, 46).trimEnd()}…` : content
            set((s) => ({ activeId: threadId, threads: [{ id: threadId!, title, updatedAt: Date.now(), messages: [message] }, ...s.threads] }))
          } else {
            set((s) => ({ threads: s.threads.map((t) => (t.id === threadId ? { ...t, updatedAt: Date.now(), messages: [...t.messages, message] } : t)) }))
          }
          set({ draft: '' })
          await run(threadId)
        },
        stop: () => {
          const id = get().inflight
          if (!id) return
          demoSignal.stopped = true
          void aiApi.cancel(id)
        },
        retry: async () => {
          const threadId = get().activeId
          if (!threadId || get().inflight) return
          set((s) => ({
            threads: s.threads.map((t) => {
              if (t.id !== threadId) return t
              const last = t.messages[t.messages.length - 1]
              return last?.role === 'assistant' ? { ...t, messages: t.messages.slice(0, -1) } : t
            }),
          }))
          await run(threadId)
        },
      }
    },
    {
      name: 'bt.chat',
      version: 1,
      partialize: (s) => ({ owner: s.owner, threads: s.threads.slice(0, 50), activeId: s.activeId }),
      // A reload mid-stream leaves a message that will never finish.
      onRehydrateStorage: () => (state) => {
        if (!state) return
        state.threads = state.threads.map((t) => ({
          ...t,
          messages: t.messages.map((m) => (m.status === 'thinking' || m.status === 'streaming' ? { ...m, status: 'stopped' } : m)),
        }))
      },
    },
  ),
)

const sanitizeThreads = (threads: Thread[]): Thread[] =>
  threads.map((t) => ({
    ...t,
    messages: t.messages.map((m) => (m.status === 'thinking' || m.status === 'streaming' ? { ...m, status: 'stopped' } : m)),
  }))

/** Each local profile keeps its own conversations. */
export function switchChatOwner(userId: string) {
  const chat = useChat.getState()
  if (chat.owner === userId) return
  if (chat.inflight) chat.stop()
  if (chat.owner) localStorage.setItem(`bt.chat:${chat.owner}`, JSON.stringify({ threads: sanitizeThreads(chat.threads.slice(0, 50)), activeId: chat.activeId }))
  let saved: { threads: Thread[]; activeId: string | null } | null = null
  try {
    saved = JSON.parse(localStorage.getItem(`bt.chat:${userId}`) ?? 'null')
  } catch {
    saved = null
  }
  // Threads from before profiles existed go to whoever signs in first
  const keepLegacy = chat.owner === null
  useChat.setState({
    owner: userId,
    threads: sanitizeThreads(saved?.threads ?? (keepLegacy ? chat.threads : [])),
    activeId: saved?.activeId ?? (keepLegacy ? chat.activeId : null),
    inflight: null,
    draft: '',
  })
}
