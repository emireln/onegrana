import { motion } from 'motion/react'
import { lazy, Suspense, useId, useMemo } from 'react'
import type { MascotMood } from './Mascot3D'

export type { MascotMood }
export const MASCOT_NAME = 'Sprig'

const Mascot3D = lazy(() => import('./Mascot3D'))

/** The full 3D Sprig (hero spots). Falls back to the flat avatar while three.js loads. */
export function Mascot({ size = 180, mood = 'idle', className }: { size?: number; mood?: MascotMood; className?: string }) {
  return (
    <Suspense fallback={<div className={className} style={{ width: size, height: size, display: 'grid', placeItems: 'center' }}><SprigAvatar size={size * 0.5} mood={mood} /></div>}>
      <Mascot3D size={size} mood={mood} className={className} />
    </Suspense>
  )
}

/**
 * Flat Sprig for small sizes (message avatars, chips). Same silhouette as
 * the 3D one: round lime seed, two-leaf sprout, blinking eyes.
 */
export function SprigAvatar({ size = 28, mood = 'idle', className }: { size?: number; mood?: MascotMood; className?: string }) {
  // Each instance blinks on its own rhythm so a column of avatars never syncs up
  const rhythm = useMemo(() => ({ every: 2.8 + Math.random() * 2.6, offset: Math.random() * 2 }), [])
  const gid = useId().replace(/:/g, '')
  const thinking = mood === 'thinking'
  const happy = mood === 'happy'

  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className={className} role="img" aria-label={MASCOT_NAME} style={{ overflow: 'visible' }}>
      <motion.g animate={{ y: thinking ? [0, -1.2, 0] : [0, -0.6, 0] }} transition={{ duration: thinking ? 0.7 : 2.6, repeat: Infinity, ease: 'easeInOut' }}>
        {/* sprout */}
        <motion.g
          style={{ transformOrigin: '20px 10px', transformBox: 'view-box' }}
          animate={{ rotate: thinking ? [-14, 14, -14] : [-5, 5, -5] }}
          transition={{ duration: thinking ? 0.5 : 3, repeat: Infinity, ease: 'easeInOut' }}
        >
          <path d="M20 10.4C20 8.6 20.3 7.2 20 5.8" fill="none" stroke="#4f8a00" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M20 6C17.8 3.4 14.4 2.5 11.8 3.6 13.6 6.4 16.9 7.4 20 6Z" fill="#b9ff4a" />
          <path d="M20 6C22.2 3.4 25.6 2.5 28.2 3.6 26.4 6.4 23.1 7.4 20 6Z" fill="#b9ff4a" />
        </motion.g>

        {/* round body with soft studio shading */}
        <defs>
          <radialGradient id={`${gid}-body`} cx="38%" cy="32%" r="78%">
            <stop offset="0" stopColor="#d4ff7a" />
            <stop offset=".45" stopColor="#a1fc0c" />
            <stop offset="1" stopColor="#6cbf00" />
          </radialGradient>
          <radialGradient id={`${gid}-shine`} cx="50%" cy="50%" r="50%">
            <stop offset="0" stopColor="#fff" stopOpacity=".75" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="20" cy="23.4" r="13.6" fill={`url(#${gid}-body)`} />
        <ellipse cx="14.6" cy="16.6" rx="4.6" ry="3" fill={`url(#${gid}-shine)`} transform="rotate(-28 14.6 16.6)" />

        {/* cheeks */}
        <ellipse cx="11.6" cy="26.4" rx="2.1" ry="1.2" fill="#ff8fa3" opacity=".5" />
        <ellipse cx="28.4" cy="26.4" rx="2.1" ry="1.2" fill="#ff8fa3" opacity=".5" />

        {/* eyes */}
        <motion.g animate={{ x: thinking ? 1.2 : 0, y: thinking ? -1.6 : 0 }} transition={{ type: 'spring', stiffness: 200, damping: 18 }}>
          {[15, 25].map((cx) => (
            <motion.g
              key={cx}
              style={{ transformOrigin: `${cx}px 22.5px`, transformBox: 'view-box' }}
              animate={{ scaleY: happy ? 0.45 : [1, 1, 0.08, 1, 1] }}
              transition={happy ? { duration: 0.2 } : { duration: rhythm.every, times: [0, 0.9, 0.94, 0.98, 1], repeat: Infinity, delay: rhythm.offset }}
            >
              <rect x={cx - 2.1} y="19.4" width="4.2" height="6.2" rx="2.1" fill="#0b1400" />
              <circle cx={cx + 0.8} cy="21" r=".9" fill="#fff" />
            </motion.g>
          ))}
        </motion.g>

        {/* mouth */}
        <motion.path
          d={happy ? 'M16.6 28.6 Q20 32.4 23.4 28.6' : thinking ? 'M18.4 29.6 Q20 30.4 21.6 29.6' : 'M17.4 28.8 Q20 31.4 22.6 28.8'}
          animate={{ d: happy ? 'M16.6 28.6 Q20 32.4 23.4 28.6' : thinking ? 'M18.4 29.6 Q20 30.4 21.6 29.6' : 'M17.4 28.8 Q20 31.4 22.6 28.8' }}
          fill="none"
          stroke="#0b1400"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </motion.g>
    </svg>
  )
}
