/**
 * Models installed in local runtimes (Ollama). Read from the runtime itself,
 * through Rust in the desktop app or straight from the browser preview,
 * and kept for the session.
 */
import { create } from 'zustand'
import { aiApi, isTauri } from '@/lib/api'
import type { Provider } from '@/lib/providers'
import { useSettings } from './settings'

export type LocalStatus = 'idle' | 'loading' | 'ready' | 'offline'

interface LocalModelsState {
  lists: Record<string, string[]>
  status: Record<string, LocalStatus>
  /** Ask the runtime what is installed; repeated calls within a few seconds reuse the answer */
  detect: (provider: Provider, force?: boolean) => Promise<string[]>
}

const checkedAt: Record<string, number> = {}
const pending: Record<string, Promise<string[]> | undefined> = {}

async function listInstalled(provider: Provider, baseUrl: string): Promise<string[]> {
  if (isTauri) return aiApi.listModels(provider.id, provider.wire, baseUrl, false)
  const res = await fetch(`${baseUrl.replace(/\/+$/, '')}/models`, { signal: AbortSignal.timeout(4000) })
  if (!res.ok) throw new Error(String(res.status))
  const body = (await res.json()) as { data?: { id?: string }[] }
  return (body.data ?? []).map((m) => m.id).filter((id): id is string => !!id).sort()
}

export const useLocalModels = create<LocalModelsState>()((set, get) => ({
  lists: {},
  status: {},
  detect: (provider, force = false) => {
    if (!provider.local) return Promise.resolve(provider.models)
    const fresh = Date.now() - (checkedAt[provider.id] ?? 0) < 5000
    if (!force && fresh && get().status[provider.id] !== 'loading') return Promise.resolve(get().lists[provider.id] ?? [])
    if (pending[provider.id]) return pending[provider.id]!
    set((s) => ({ status: { ...s.status, [provider.id]: 'loading' } }))
    const baseUrl = useSettings.getState().baseUrls[provider.id] || provider.baseUrl
    const job = listInstalled(provider, baseUrl)
      .then((list) => {
        set((s) => ({ lists: { ...s.lists, [provider.id]: list }, status: { ...s.status, [provider.id]: 'ready' } }))
        return list
      })
      .catch(() => {
        set((s) => ({ lists: { ...s.lists, [provider.id]: [] }, status: { ...s.status, [provider.id]: 'offline' } }))
        return [] as string[]
      })
      .finally(() => {
        checkedAt[provider.id] = Date.now()
        pending[provider.id] = undefined
      })
    pending[provider.id] = job
    return job
  },
}))

/** Models to offer for a provider: what is installed for local runtimes, else the suggestions. */
export function modelOptions(provider: Provider, installed: string[] | undefined): string[] {
  return provider.local ? (installed ?? []) : provider.models
}

/**
 * The model a request should use: the saved pick, unless it is a local
 * model that is no longer installed, then the first installed one.
 */
export function resolveModel(provider: Provider, chosen: string | undefined, installed: string[] | undefined): string {
  if (!provider.local) return chosen || provider.models[0]
  if (!installed) return chosen ?? ''
  return chosen && installed.includes(chosen) ? chosen : (installed[0] ?? '')
}

/** Model for the default provider, detecting local installs first when needed. */
export async function currentModel(provider: Provider): Promise<string> {
  const chosen = useSettings.getState().models[provider.id]
  if (!provider.local) return resolveModel(provider, chosen, undefined)
  const installed = await useLocalModels.getState().detect(provider)
  return resolveModel(provider, chosen, installed)
}
