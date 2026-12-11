import { motion } from 'motion/react'
import { lazy, Suspense, useEffect, useState } from 'react'
import type { MascotMood } from './lime'

export type { MascotMood }
export const MASCOT_NAME = 'Tri'

const LimeCanvas = lazy(() => import('./LimeCanvas'))

interface MascotProps {
  size?: number
  mood?: MascotMood
  className?: string
  /** Hover, poke and squish with the pointer (default on) */
  interactive?: boolean
  /** Poke or long-press on Tri */
  onActivate?: () => void
}

/** The live 3D Tri for hero spots. Shows the still portrait while three.js loads. */
export function Mascot({ size = 180, mood = 'idle', className, interactive, onActivate }: MascotProps) {
  return (
    <Suspense
      fallback={
        <div className={className} style={{ width: size, height: size, display: 'grid', placeItems: 'center' }}>
          <TriAvatar size={size * 0.62} mood={mood} still />
        </div>
      }
    >
      <LimeCanvas size={size} mood={mood} className={className} interactive={interactive} onActivate={onActivate} />
    </Suspense>
  )
}

const portraits: Partial<Record<MascotMood, string>> = {}

/**
 * Small Tri (message avatars, chips): a still portrait of the 3D mascot,
 * rendered once per mood, so a long chat never opens a WebGL context per row.
 */
export function TriAvatar({ size = 28, mood = 'idle', className, still }: { size?: number; mood?: MascotMood; className?: string; still?: boolean }) {
  const [src, setSrc] = useState(portraits[mood] ?? null)

  useEffect(() => {
    if (portraits[mood]) return setSrc(portraits[mood]!)
    let live = true
    void import('./lime').then(({ mascotPortrait }) => {
      const url = mascotPortrait(mood)
      if (url) portraits[mood] = url
      if (live) setSrc(url)
    })
    return () => {
      live = false
    }
  }, [mood])

  const thinking = mood === 'thinking'
  return (
    <motion.span
      role="img"
      aria-label={MASCOT_NAME}
      className={className}
      style={{ width: size, height: size, display: 'inline-grid', placeItems: 'center', flexShrink: 0 }}
      animate={still ? undefined : { y: thinking ? [0, -size * 0.06, 0] : [0, -size * 0.025, 0] }}
      transition={{ duration: thinking ? 0.7 : 2.8, repeat: Infinity, ease: 'easeInOut' }}
    >
      {src ? (
        <img src={src} alt="" draggable={false} style={{ width: '118%', height: '118%', maxWidth: 'none', objectFit: 'contain', pointerEvents: 'none' }} />
      ) : (
        <span style={{ width: '78%', height: '72%', borderRadius: '46%', background: 'radial-gradient(circle at 38% 30%, #e5ff66, #cfff04 55%, #789900)' }} />
      )}
    </motion.span>
  )
}
