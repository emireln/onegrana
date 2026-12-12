/**
 * Bridge to the Rust core. Inside Tauri every call goes over IPC; in a plain
 * browser (vite dev preview) the same API is served from localStorage so
 * the UI can be developed without the native shell.
 */
import type { Account, Snapshot, Transaction } from './types'
import type { Wire } from './providers'
import { createStarter, isSampleLedger } from './starter'
import { useSettings, type Locale } from '@/store/settings'

const locale = () => useSettings.getState().locale

export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core')
  return invoke<T>(cmd, args)
}

// ── Ledger ──────────────────────────────────────────────────────────────

/** Browser preview keeps one ledger per local profile in localStorage. */
let demoUser = 'guest'
const demoKey = () => `bt.demo-ledger:${demoUser}`

/** A fresh profile (or a leftover sample ledger from older builds) gets the starter tree. */
const fresh = (snap: Snapshot | null): Snapshot => (!snap || !snap.categories.length || isSampleLedger(snap) ? createStarter(locale()) : snap)

function demoLoad(): Snapshot {
  let snap: Snapshot | null = null
  try {
    snap = JSON.parse(localStorage.getItem(demoKey()) ?? 'null') as Snapshot | null
  } catch {
    snap = null
  }
  const out = fresh(snap)
  if (out !== snap) demoSave(out)
  return out
}

function demoSave(snap: Snapshot) {
  localStorage.setItem(demoKey(), JSON.stringify(snap))
}

function validateTxn(t: Transaction) {
  if (t.postings.length < 2) throw new Error('ledger.err.postings')
  if (t.postings.reduce((s, p) => s + p.amount, 0) !== 0) throw new Error('ledger.err.unbalanced')
  for (const p of t.postings) if (Boolean(p.accountId) === Boolean(p.categoryId)) throw new Error('ledger.err.target')
}

export const ledgerApi = {
  async load(): Promise<Snapshot> {
    if (!isTauri) return demoLoad()
    const snap = (await invoke<boolean>('ledger_is_empty')) ? null : await invoke<Snapshot>('ledger_snapshot')
    const out = fresh(snap)
    if (out !== snap) await invoke('ledger_import', { snapshot: out })
    return out
  },
  async upsert(transaction: Transaction): Promise<void> {
    if (isTauri) return void (await invoke('ledger_upsert_transaction', { transaction }))
    validateTxn(transaction)
    const snap = demoLoad()
    snap.transactions = [transaction, ...snap.transactions.filter((t) => t.id !== transaction.id)].sort((a, b) => b.date.localeCompare(a.date))
    demoSave(snap)
  },
  async upsertMany(transactions: Transaction[]): Promise<void> {
    if (isTauri) return void (await invoke('ledger_upsert_transactions', { transactions }))
    for (const t of transactions) validateTxn(t)
    const snap = demoLoad()
    const ids = new Set(transactions.map((t) => t.id))
    snap.transactions = [...transactions, ...snap.transactions.filter((t) => !ids.has(t.id))].sort((a, b) => b.date.localeCompare(a.date))
    demoSave(snap)
  },
  async remove(id: string): Promise<void> {
    if (isTauri) return void (await invoke('ledger_delete_transaction', { id }))
    const snap = demoLoad()
    snap.transactions = snap.transactions.filter((t) => t.id !== id)
    demoSave(snap)
  },
  async upsertAccount(account: Account): Promise<void> {
    if (isTauri) return void (await invoke('ledger_upsert_account', { account }))
    const snap = demoLoad()
    snap.accounts = [...snap.accounts.filter((a) => a.id !== account.id), account].sort((a, b) => a.sort - b.sort)
    demoSave(snap)
  },
  async removeAccount(id: string): Promise<void> {
    if (isTauri) return void (await invoke('ledger_delete_account', { id }))
    const snap = demoLoad()
    if (snap.transactions.some((t) => t.postings.some((p) => p.accountId === id))) throw new Error('ledger.err.accountInUse')
    snap.accounts = snap.accounts.filter((a) => a.id !== id)
    demoSave(snap)
  },
  async setBudget(categoryId: string, monthlyLimit: number): Promise<void> {
    if (isTauri) return void (await invoke('ledger_set_budget', { categoryId, monthlyLimit }))
    const snap = demoLoad()
    snap.budgets = snap.budgets.filter((b) => b.categoryId !== categoryId)
    if (monthlyLimit > 0) snap.budgets.push({ categoryId, monthlyLimit })
    demoSave(snap)
  },
  /** A brand-new profile starts with the category tree only. */
  async initialize(): Promise<void> {
    const snapshot = createStarter(locale())
    if (isTauri) return void (await invoke('ledger_import', { snapshot }))
    demoSave(snapshot)
  },
}

// ── Local accounts (offline) ────────────────────────────────────────────
//
// Desktop: profiles live in users.db, hashed with Argon2id in Rust, and each
// profile has its own ledger database. Browser preview: profiles live in
// localStorage, hashed with PBKDF2-SHA256 through WebCrypto.

export interface User {
  id: string
  username: string
  displayName: string
  createdAt: string
  locale: Locale
}

interface DemoUser extends User {
  salt: string
  hash: string
  recoverySalt: string
  recoveryHash: string
}

const USERS_KEY = 'bt.users'
const SESSION_KEY = 'bt.session'

const b64 = (bytes: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(bytes)))
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

async function pbkdf2(secret: string, salt: Uint8Array): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: 210_000 }, key, 256)
  return b64(bits)
}

async function hashNew(secret: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  return { salt: b64(salt), hash: await pbkdf2(secret, salt) }
}

const demoUsers = (): DemoUser[] => JSON.parse(localStorage.getItem(USERS_KEY) ?? '[]')
const saveDemoUsers = (users: DemoUser[]) => localStorage.setItem(USERS_KEY, JSON.stringify(users))
const publicUser = ({ id, username, displayName, createdAt, locale }: DemoUser): User => ({ id, username, displayName, createdAt, locale: locale ?? 'en' })

export function normalizeUsername(u: string): string {
  return u.trim().toLowerCase()
}

export function usernameProblem(u: string): string | null {
  const n = normalizeUsername(u)
  if (n.length < 3) return 'auth.err.min3'
  if (n.length > 32) return 'auth.err.max32'
  if (!/^[a-z0-9._-]+$/.test(n)) return 'auth.err.chars'
  return null
}

const normalizeCode = (c: string) => c.replace(/[^a-z0-9]/gi, '').toUpperCase()

function recoveryCode() {
  const alphabet = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
  const bytes = crypto.getRandomValues(new Uint8Array(12))
  const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('')
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8)}`
}

function demoStartSession(user: DemoUser, remember: boolean): User {
  demoUser = user.id
  localStorage.removeItem(SESSION_KEY)
  sessionStorage.removeItem(SESSION_KEY)
  ;(remember ? localStorage : sessionStorage).setItem(SESSION_KEY, user.id)
  return publicUser(user)
}

export const authApi = {
  async restore(): Promise<User | null> {
    if (isTauri) return invoke<User | null>('auth_restore')
    const id = localStorage.getItem(SESSION_KEY) ?? sessionStorage.getItem(SESSION_KEY)
    const user = id ? demoUsers().find((u) => u.id === id) : undefined
    if (!user) return null
    demoUser = user.id
    return publicUser(user)
  },
  async exists(username: string): Promise<boolean> {
    if (isTauri) return invoke<boolean>('auth_exists', { username })
    const problem = usernameProblem(username)
    if (problem) throw new Error('auth.err.username')
    const n = normalizeUsername(username)
    return demoUsers().some((u) => u.username === n)
  },
  async register(username: string, displayName: string, password: string, locale: Locale, remember: boolean): Promise<{ user: User; recoveryCode: string }> {
    if (isTauri) return invoke('auth_register', { username, displayName, password, locale, remember })
    const problem = usernameProblem(username)
    if (problem) throw new Error(problem)
    if (password.length < 8) throw new Error('auth.err.passwordShort')
    const n = normalizeUsername(username)
    const users = demoUsers()
    if (users.some((u) => u.username === n)) throw new Error('auth.err.taken')
    const code = recoveryCode()
    const pw = await hashNew(password)
    const rc = await hashNew(normalizeCode(code))
    const user: DemoUser = {
      id: crypto.randomUUID(),
      username: n,
      displayName: displayName.trim() || n,
      createdAt: new Date().toISOString(),
      locale,
      salt: pw.salt,
      hash: pw.hash,
      recoverySalt: rc.salt,
      recoveryHash: rc.hash,
    }
    saveDemoUsers([...users, user])
    return { user: demoStartSession(user, remember), recoveryCode: code }
  },
  async login(username: string, password: string, remember: boolean): Promise<User> {
    if (isTauri) return invoke<User>('auth_login', { username, password, remember })
    const user = demoUsers().find((u) => u.username === normalizeUsername(username))
    if (!user || (await pbkdf2(password, unb64(user.salt))) !== user.hash) throw new Error('auth.err.wrongPassword')
    return demoStartSession(user, remember)
  },
  async reset(username: string, recoveryCode: string, newPassword: string, remember: boolean): Promise<User> {
    if (isTauri) return invoke<User>('auth_reset', { username, recoveryCode, newPassword, remember })
    if (newPassword.length < 8) throw new Error('auth.err.passwordShort')
    const users = demoUsers()
    const user = users.find((u) => u.username === normalizeUsername(username))
    if (!user || (await pbkdf2(normalizeCode(recoveryCode), unb64(user.recoverySalt))) !== user.recoveryHash) throw new Error('auth.err.wrongCode')
    const pw = await hashNew(newPassword)
    Object.assign(user, pw)
    saveDemoUsers(users)
    return demoStartSession(user, remember)
  },
  async setLocale(locale: Locale): Promise<User | null> {
    if (isTauri) return invoke<User>('auth_set_locale', { locale })
    const users = demoUsers()
    const user = users.find((u) => u.id === demoUser)
    if (!user) return null
    user.locale = locale
    saveDemoUsers(users)
    return publicUser(user)
  },
  async logout(): Promise<void> {
    if (isTauri) return void (await invoke('auth_logout'))
    localStorage.removeItem(SESSION_KEY)
    sessionStorage.removeItem(SESSION_KEY)
    demoUser = 'guest'
  },
}

// ── API keys — the webview can store or delete a key, never read it ────

const demoKeys = new Set<string>()
const demoKeyId = (provider: string) => `${demoUser}:${provider}`

export const secretsApi = {
  async status(providers: string[]): Promise<Record<string, boolean>> {
    if (isTauri) return invoke('secret_status', { providers })
    return Object.fromEntries(providers.map((p) => [p, demoKeys.has(demoKeyId(p))]))
  },
  async save(provider: string, key: string): Promise<void> {
    if (isTauri) return void (await invoke('secret_set', { provider, key }))
    if (!key.trim()) throw new Error('ai.err.emptyKey')
    demoKeys.add(demoKeyId(provider)) // the browser preview never keeps the key itself
  },
  async remove(provider: string): Promise<void> {
    if (isTauri) return void (await invoke('secret_delete', { provider }))
    demoKeys.delete(demoKeyId(provider))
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
