import { clsx, type ClassValue } from 'clsx'

export const cn = (...inputs: ClassValue[]) => clsx(inputs)

export const EASE = [0.22, 1, 0.36, 1] as const
export const EASE_BOUNCE = [0.34, 1.36, 0.64, 1] as const
export const SPRING = { type: 'spring', stiffness: 380, damping: 32, mass: 0.8 } as const
export const SPRING_SOFT = { type: 'spring', stiffness: 170, damping: 26 } as const

/** Pierre-style entrance: rise, fade and un-blur. */
export const blurIn = (delay = 0, y = 10) => ({
  initial: { opacity: 0, y, filter: 'blur(6px)' },
  animate: { opacity: 1, y: 0, filter: 'blur(0px)' },
  transition: { duration: 0.5, delay, ease: EASE },
})
