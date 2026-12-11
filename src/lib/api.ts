/**
 * Bridge to the Rust core. Inside Tauri every call goes over IPC; in a plain
 * browser (vite dev preview) the same API is served by an in-memory demo so
 * the UI can be developed without the native shell.
 */
import type { Snapshot, Transaction } from './types'
import type { Wire } from './providers'
import { createSeed } from './seed'

export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core')
  return invoke<T>(cmd, args)
}

// ── Ledger ──────────────────────────────────────────────────────────────

const DEMO_KEY = 'bt.demo-ledger'

function demoLoad(): Snapshot {
  const raw = localStorage.getItem(DEMO_KEY)
  if (raw) {
    try {
      return JSON.parse(raw) as Snapshot
    } catch {
      /* fall through to a fresh seed */
    }
  }
  const seed = createSeed()
  localStorage.setItem(DEMO_KEY, JSON.stringify(seed))
  return seed
}

function demoSave(snap: Snapshot) {
  localStorage.setItem(DEMO_KEY, JSON.stringify(snap))
}

export const ledgerApi = {
  async load(): Promise<Snapshot> {
    if (!isTauri) return demoLoad()
    if (await invoke<boolean>('ledger_is_empty')) await invoke('ledger_import', { snapshot: createSeed() })
    return invoke<Snapshot>('ledger_snapshot')
  },
  async upsert(transaction: Transaction): Promise<void> {
    if (isTauri) return void (await invoke('ledger_upsert_transaction', { transaction }))
    const snap = demoLoad()
    snap.transactions = [transaction, ...snap.transactions.filter((t) => t.id !== transaction.id)].sort((a, b) => b.date.localeCompare(a.date))
    demoSave(snap)
  },
  async remove(id: string): Promise<void> {
    if (isTauri) return void (await invoke('ledger_delete_transaction', { id }))
    const snap = demoLoad()
    snap.transactions = snap.transactions.filter((t) => t.id !== id)
    demoSave(snap)
  },
  async resetDemo(): Promise<Snapshot> {
    if (isTauri) {
      await invoke('ledger_import', { snapshot: createSeed() })
      return invoke<Snapshot>('ledger_snapshot')
    }
    localStorage.removeItem(DEMO_KEY)
    return demoLoad()
  },
}

// ── API keys — the webview can store or delete a key, never read it ────

const demoKeys = new Set<string>()

export const secretsApi = {
  async status(providers: string[]): Promise<Record<string, boolean>> {
    if (isTauri) return invoke('secret_status', { providers })
    return Object.fromEntries(providers.map((p) => [p, demoKeys.has(p)]))
  },
  async save(provider: string, key: string): Promise<void> {
    if (isTauri) return void (await invoke('secret_set', { provider, key }))
    demoKeys.add(provider) // the browser preview never keeps the key itself
  },
  async remove(provider: string): Promise<void> {
    if (isTauri) return void (await invoke('secret_delete', { provider }))
    demoKeys.delete(provider)
  },
}

// ── AI streaming ────────────────────────────────────────────────────────

export type StreamEvent =
  | { type: 'started' }
  | { type: 'delta'; text: string }
  | { type: 'done'; finishReason: string | null }
  | { type: 'error'; message: string }

export interface ChatRequest {
  requestId: string
  provider: string
  wire: Wire
  baseUrl: string
  model: string
  system?: string
  messages: { role: 'user' | 'assistant'; content: string }[]
  temperature?: number
  maxTokens?: number
  requiresKey: boolean
}

export const aiApi = {
  async chat(request: ChatRequest, onEvent: (e: StreamEvent) => void): Promise<void> {
    const { Channel } = await import('@tauri-apps/api/core')
    const channel = new Channel<StreamEvent>()
    channel.onmessage = onEvent
    await invoke('ai_chat', { request, onEvent: channel })
  },
  async cancel(requestId: string): Promise<void> {
    if (isTauri) await invoke('ai_cancel', { requestId })
  },
  async listModels(provider: string, wire: Wire, baseUrl: string, requiresKey: boolean): Promise<string[]> {
    return invoke('ai_list_models', { provider, wire, baseUrl, requiresKey })
  },
}

export async function openExternal(url: string) {
  if (isTauri) {
    const { openUrl } = await import('@tauri-apps/plugin-opener')
    await openUrl(url)
  } else {
    window.open(url, '_blank', 'noopener')
  }
}
