import { create } from 'zustand'

type Phase = 'setup' | 'tour' | null
/** 'setup': the wizard is finished and only the tour is left */
type Status = 'setup' | 'done' | 'dismissed'

/** Per profile, on this computer: whether setup + tour finished or were turned off for good. */
const key = (userId: string) => `bt.onboarding:${userId}`

export function onboardingStatus(userId: string): Status | null {
  const v = localStorage.getItem(key(userId))
  return v === 'setup' || v === 'done' || v === 'dismissed' ? v : null
}

interface OnboardingState {
  phase: Phase
  /** Closed with "later": stays away until the next sign-in */
  snoozed: boolean
  start: (phase?: Exclude<Phase, null>) => void
  next: () => void
  later: () => void
  finish: (userId: string, status: Status) => void
  reset: () => void
}

export const useOnboarding = create<OnboardingState>((set) => ({
  phase: null,
  snoozed: false,
  start: (phase = 'setup') => set({ phase, snoozed: false }),
  next: () => set((s) => ({ phase: s.phase === 'setup' ? 'tour' : null })),
  later: () => set({ phase: null, snoozed: true }),
  finish: (userId, status) => {
    localStorage.setItem(key(userId), status)
    set({ phase: null })
  },
  reset: () => set({ phase: null, snoozed: false }),
}))
