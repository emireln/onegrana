import { create } from 'zustand'
import type { Account } from '@/lib/types'

interface UiState {
  palette: boolean
  newTransaction: boolean
  /** Account being edited, 'new' for a fresh one, or closed */
  accountDialog: Account | 'new' | null
  budgetDialog: boolean
  setPalette: (open: boolean) => void
  setNewTransaction: (open: boolean) => void
  setAccountDialog: (v: Account | 'new' | null) => void
  setBudgetDialog: (open: boolean) => void
}

export const useUi = create<UiState>((set) => ({
  palette: false,
  newTransaction: false,
  accountDialog: null,
  budgetDialog: false,
  setPalette: (palette) => set({ palette }),
  setNewTransaction: (newTransaction) => set({ newTransaction }),
  setAccountDialog: (accountDialog) => set({ accountDialog }),
  setBudgetDialog: (budgetDialog) => set({ budgetDialog }),
}))
