import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { PROVIDERS, RETIRED_MODELS } from '@/lib/providers'

export type Locale = 'en' | 'pt-BR'

const firstLocale = (): Locale =>
  typeof navigator !== 'undefined' && (navigator.languages ?? [navigator.language]).some((l) => l?.toLowerCase().startsWith('pt')) ? 'pt-BR' : 'en'

export type Theme = 'dark' | 'light' | 'system'

interface SettingsState {
  theme: Theme
  locale: Locale
  reducedMotion: boolean
  privacy: boolean
  currency: string
  railExpanded: boolean
  /** Tri floating at the bottom right */
  mascotWidget: boolean
  provider: string
  /** Chosen model per provider */
  models: Record<string, string>
  /** Base URL overrides per provider (self-hosted, proxies) */
  baseUrls: Record<string, string>
  set: (patch: Partial<Omit<SettingsState, 'set' | 'setModel' | 'setBaseUrl'>>) => void
  setModel: (provider: string, model: string) => void
  setBaseUrl: (provider: string, url: string) => void
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      theme: 'dark',
      locale: firstLocale(),
      reducedMotion: false,
      privacy: false,
      currency: 'USD',
      railExpanded: false,
      mascotWidget: true,
      provider: 'anthropic',
      models: Object.fromEntries(PROVIDERS.filter((p) => p.models.length).map((p) => [p.id, p.models[0]])),
      baseUrls: {},
      set: (patch) => set(patch),
      setModel: (provider, model) => set((s) => ({ models: { ...s.models, [provider]: model } })),
      setBaseUrl: (provider, url) => set((s) => ({ baseUrls: { ...s.baseUrls, [provider]: url } })),
    }),
    {
      name: 'bt.settings',
      version: 2,
      // v2: model lists refreshed and Ollama reads installed models. Saved
      // picks of a retired suggestion move to the new default (or, for
      // Ollama, to whatever is installed).
      migrate: (state, version) => {
        const s = state as SettingsState
        if (version < 2 && s?.models) {
          const models = { ...s.models }
          for (const [id, retired] of Object.entries(RETIRED_MODELS)) {
            if (!retired.includes(models[id])) continue
            const next = PROVIDERS.find((p) => p.id === id)?.models[0]
            if (next) models[id] = next
            else delete models[id]
          }
          return { ...s, models }
        }
        return s
      },
    },
  ),
)
