import { create } from 'zustand'

interface UiState {
  palette: boolean
  newTransaction: boolean
  setPalette: (open: boolean) => void
  setNewTransaction: (open: boolean) => void
}

export const useUi = create<UiState>((set) => ({
  palette: false,
  newTransaction: false,
  setPalette: (palette) => set({ palette }),
  setNewTransaction: (newTransaction) => set({ newTransaction }),
}))
