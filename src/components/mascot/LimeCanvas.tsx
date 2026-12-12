import { useEffect, useRef } from 'react'
import { LimeMascot, type MascotMood } from './lime'

export interface LimeCanvasProps {
  size: number
  mood: MascotMood
  className?: string
  interactive?: boolean
  onActivate?: () => void
}

/** Live 3D Tri. One WebGL context per instance, freed on unmount. */
export default function LimeCanvas({ size, mood, className, interactive = true, onActivate }: LimeCanvasProps) {
  const host = useRef<HTMLDivElement>(null)
  const mascot = useRef<LimeMascot | null>(null)
  const activate = useRef(onActivate)
  activate.current = onActivate

  const moodRef = useRef(mood)
  moodRef.current = mood

  useEffect(() => {
    if (!host.current) return
    const m = new LimeMascot(host.current, { interactive, onActivate: () => activate.current?.() })
    m.setMood(moodRef.current)
    mascot.current = m
    return () => {
      m.dispose()
      mascot.current = null
    }
  }, [interactive])

  useEffect(() => mascot.current?.setMood(mood), [mood])

  return <div ref={host} className={className} style={{ width: size, height: size, touchAction: 'none', userSelect: 'none' }} />
}
