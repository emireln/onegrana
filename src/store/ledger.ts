import { create } from 'zustand'
import { useMemo } from 'react'
import { ledgerApi } from '@/lib/api'
import { buildIndex, type LedgerIndex } from '@/lib/aggregates'
import type { Snapshot, Transaction } from '@/lib/types'
import { localizeSnapshot } from '@/lib/seed'
import { useSettings } from './settings'

interface LedgerState {
  snapshot: Snapshot | null
  status: 'idle' | 'loading' | 'ready' | 'error'
  error: string | null
  load: () => Promise<void>
  upsert: (t: Transaction) => Promise<void>
  remove: (id: string) => Promise<void>
  resetDemo: () => Promise<void>
  clear: () => void
}

export const useLedger = create<LedgerState>((set, get) => ({
  snapshot: null,
  status: 'idle',
  error: null,
  load: async () => {
    if (get().status === 'loading') return
    set({ status: 'loading', error: null })
    try {
      set({ snapshot: await ledgerApi.load(), status: 'ready' })
    } catch (e) {
      set({ status: 'error', error: String(e) })
    }
  },
  upsert: async (t) => {
    await ledgerApi.upsert(t)
    const snap = get().snapshot
    if (!snap) return
    const transactions = [t, ...snap.transactions.filter((x) => x.id !== t.id)].sort((a, b) => b.date.localeCompare(a.date))
    set({ snapshot: { ...snap, transactions } })
  },
  remove: async (id) => {
    await ledgerApi.remove(id)
    const snap = get().snapshot
    if (snap) set({ snapshot: { ...snap, transactions: snap.transactions.filter((t) => t.id !== id) } })
  },
  resetDemo: async () => {
    set({ snapshot: await ledgerApi.resetDemo(), status: 'ready' })
  },
  clear: () => set({ snapshot: null, status: 'idle', error: null }),
}))

/** Memoised read model; recomputed only when the snapshot changes. */
export function useLedgerIndex(): LedgerIndex | null {
  const snapshot = useLedger((s) => s.snapshot)
  const locale = useSettings((s) => s.locale)
  return useMemo(() => (snapshot ? buildIndex(localizeSnapshot(snapshot, locale)) : null), [snapshot, locale])
}
