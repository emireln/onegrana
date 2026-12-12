import { create } from 'zustand'
import { authApi, ledgerApi, type User } from '@/lib/api'
import { useLedger } from './ledger'
import { switchChatOwner, useChat } from './chat'
import { useSettings, type Locale } from './settings'

interface AuthState {
  status: 'checking' | 'signedOut' | 'signedIn'
  user: User | null
  /** Shown once right after sign-up so it can be written down */
  recoveryCode: string | null
  restore: () => Promise<void>
  login: (username: string, password: string, remember: boolean) => Promise<void>
  register: (input: { username: string; displayName: string; password: string; locale: Locale; remember: boolean }) => Promise<void>
  reset: (username: string, code: string, password: string, remember: boolean) => Promise<void>
  /** Changes the UI language and remembers it on the signed-in profile. */
  setLocale: (locale: Locale) => Promise<void>
  logout: () => Promise<void>
  dismissRecovery: () => void
}

const enter = (user: User) => {
  if (user.locale) useSettings.getState().set({ locale: user.locale })
  switchChatOwner(user.id)
  useLedger.getState().clear()
  return { status: 'signedIn' as const, user }
}

export const useAuth = create<AuthState>((set) => ({
  status: 'checking',
  user: null,
  recoveryCode: null,
  restore: async () => {
    try {
      const user = await authApi.restore()
      set(user ? enter(user) : { status: 'signedOut' })
    } catch {
      set({ status: 'signedOut' })
    }
  },
  login: async (username, password, remember) => {
    set(enter(await authApi.login(username, password, remember)))
  },
  register: async ({ username, displayName, password, locale, remember }) => {
    const { user, recoveryCode } = await authApi.register(username, displayName, password, locale, remember)
    // A Brazilian profile starts out in reais; it can be changed in Settings.
    useSettings.getState().set({ locale, currency: locale === 'pt-BR' ? 'BRL' : 'USD' })
    await ledgerApi.initialize()
    set({ ...enter(user), recoveryCode })
  },
  reset: async (username, code, password, remember) => {
    set(enter(await authApi.reset(username, code, password, remember)))
  },
  setLocale: async (locale) => {
    useSettings.getState().set({ locale })
    const user = await authApi.setLocale(locale)
    if (user) set({ user })
  },
  logout: async () => {
    useChat.getState().stop()
    await authApi.logout()
    useLedger.getState().clear()
    set({ status: 'signedOut', user: null, recoveryCode: null })
  },
  dismissRecovery: () => set({ recoveryCode: null }),
}))
