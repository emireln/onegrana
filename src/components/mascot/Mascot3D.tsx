/**
 * Sprig — Buckstree's assistant, as a live three.js character.
 * A flat-shaded lime seed with a two-leaf sprout: it breathes, bobs,
 * blinks on its own rhythm (sometimes twice), follows the cursor, hops when
 * clicked, and spins its sprout like a propeller while thinking.
 */
import { useEffect, useRef } from 'react'
import * as THREE from 'three'

export type MascotMood = 'idle' | 'thinking' | 'happy'

interface Props {
  size?: number
  mood?: MascotMood
  className?: string
}

const LIME = 0xa1fc0c
const INK = 0x0b1400

export default function Mascot3D({ size = 180, mood = 'idle', className }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const shadow = useRef<HTMLDivElement>(null)
  const moodRef = useRef<MascotMood>(mood)
  moodRef.current = mood

  useEffect(() => {
    const el = host.current
    if (!el) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduced'

    // ── Renderer / scene ────────────────────────────────────────────────
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(size, size)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.05
    el.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50)
    camera.position.set(0, 0.35, 7.4)
    camera.lookAt(0, 0.3, 0)

    scene.add(new THREE.HemisphereLight(0xffffff, 0x1f3300, 1.25))
    const key = new THREE.DirectionalLight(0xffffff, 2.1)
    key.position.set(2.5, 3.5, 4)
    scene.add(key)
    const rim = new THREE.DirectionalLight(0xd9ffa0, 1.4)
    rim.position.set(-3, 2, -3)
    scene.add(rim)

    const disposables: { dispose: () => void }[] = []
    const track = <T extends { dispose: () => void }>(x: T) => (disposables.push(x), x)

    // ── Character ───────────────────────────────────────────────────────
    const root = new THREE.Group()
    scene.add(root)
    const body = new THREE.Group()
    root.add(body)

    const skin = track(new THREE.MeshStandardMaterial({ color: LIME, flatShading: true, roughness: 0.42, metalness: 0.04, emissive: 0x3a6a00, emissiveIntensity: 0.18 }))
    const ink = track(new THREE.MeshStandardMaterial({ color: INK, roughness: 0.25, metalness: 0.1 }))
    const shine = track(new THREE.MeshBasicMaterial({ color: 0xffffff }))
    const blush = track(new THREE.MeshBasicMaterial({ color: 0xff8fa3, transparent: true, opacity: 0.45 }))
    const stemMat = track(new THREE.MeshStandardMaterial({ color: 0x4f8a00, flatShading: true, roughness: 0.6 }))
    const leafMat = track(new THREE.MeshStandardMaterial({ color: 0xb8ff3d, flatShading: true, roughness: 0.38, emissive: 0x3a6a00, emissiveIntensity: 0.22 }))

    const shell = new THREE.Mesh(track(new THREE.IcosahedronGeometry(1, 1)), skin)
    shell.scale.set(1.04, 0.95, 0.9)
    body.add(shell)

    // Face sits on the front facets
    const face = new THREE.Group()
    face.position.z = 0.79
    body.add(face)

    const eyeGeo = track(new THREE.SphereGeometry(0.13, 24, 16))
    const shineGeo = track(new THREE.SphereGeometry(0.038, 12, 8))
    const makeEye = (x: number) => {
      const pivot = new THREE.Group()
      pivot.position.set(x, 0.12, 0.04)
      const eye = new THREE.Mesh(eyeGeo, ink)
      eye.scale.set(0.92, 1.3, 0.55)
      const glint = new THREE.Mesh(shineGeo, shine)
      glint.position.set(0.045, 0.075, 0.06)
      pivot.add(eye, glint)
      face.add(pivot)
      return pivot
    }
    const eyes = [makeEye(-0.3), makeEye(0.3)]

    const mouth = new THREE.Mesh(track(new THREE.TorusGeometry(0.1, 0.026, 8, 24, Math.PI)), ink)
    mouth.rotation.z = Math.PI
    mouth.position.set(0, -0.14, 0.06)
    face.add(mouth)

    const cheekGeo = track(new THREE.CircleGeometry(0.1, 20))
    for (const x of [-0.5, 0.5]) {
      const cheek = new THREE.Mesh(cheekGeo, blush)
      cheek.position.set(x, -0.08, -0.06)
      cheek.rotation.y = x * 0.9
      cheek.scale.y = 0.6
      face.add(cheek)
    }

    // Sprout: stem + two faceted leaves, pivoting at the crown
    const crown = new THREE.Group()
    crown.position.y = 0.86
    body.add(crown)
    const stem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.035, 0.05, 0.34, 6)), stemMat)
    stem.position.y = 0.16
    crown.add(stem)
    const sprout = new THREE.Group()
    sprout.position.y = 0.32
    crown.add(sprout)
    const leafGeo = track(new THREE.OctahedronGeometry(0.3, 0))
    for (const side of [-1, 1]) {
      const leaf = new THREE.Mesh(leafGeo, leafMat)
      leaf.scale.set(1, 0.34, 0.55)
      leaf.position.set(side * 0.27, 0.06, 0)
      leaf.rotation.z = side * 0.5
      sprout.add(leaf)
    }

    // ── Interaction ─────────────────────────────────────────────────────
    const pointer = { x: 0, y: 0 }
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      pointer.x = THREE.MathUtils.clamp((e.clientX - (r.left + r.width / 2)) / (window.innerWidth / 2), -1, 1)
      pointer.y = THREE.MathUtils.clamp((e.clientY - (r.top + r.height / 2)) / (window.innerHeight / 2), -1, 1)
    }
    let hop = -1
    const onClick = () => {
      hop = 0
    }
    window.addEventListener('pointermove', onMove)
    el.addEventListener('pointerdown', onClick)

    // ── Loop ────────────────────────────────────────────────────────────
    const clock = new THREE.Clock()
    let nextBlink = 1.2
    let blinkStart = -1
    let doubleBlink = false
    let spin = 0
    let raf = 0
    const look = new THREE.Vector2()

    const frame = () => {
      raf = requestAnimationFrame(frame)
      const dt = Math.min(clock.getDelta(), 0.05)
      const t = clock.elapsedTime
      const m = moodRef.current
      const thinking = m === 'thinking'
      const speed = reduced ? 0.3 : 1

      // breathe + bob
      const bob = Math.sin(t * (thinking ? 3.6 : 2) * speed) * (thinking ? 0.07 : 0.055)
      let jump = 0
      if (hop >= 0) {
        hop += dt
        const p = hop / 0.55
        jump = p < 1 ? Math.sin(p * Math.PI) * 0.45 : 0
        if (p >= 1) hop = -1
      }
      root.position.y = bob + jump
      const breathe = Math.sin(t * 4 * speed) * 0.018
      const squash = hop >= 0 && hop < 0.08 ? -0.08 : 0
      body.scale.set(1 - breathe * 0.6 - squash * 0.5, 1 + breathe + squash, 1 - breathe * 0.6)

      // gaze: follow the cursor, or look up and away while thinking
      const tx = thinking ? 0.32 + Math.sin(t * 1.3) * 0.08 : pointer.x * 0.55
      const ty = thinking ? -0.28 : pointer.y * 0.35
      look.x += (tx - look.x) * Math.min(1, dt * 5)
      look.y += (ty - look.y) * Math.min(1, dt * 5)
      root.rotation.y = look.x
      root.rotation.x = look.y * 0.6
      root.rotation.z = -look.x * 0.06 + Math.sin(t * 1.1 * speed) * 0.02
      for (const eye of eyes) eye.position.y = 0.12 + (thinking ? 0.04 : -look.y * 0.04)

      // blink (with an occasional double)
      if (blinkStart < 0 && t > nextBlink) {
        blinkStart = t
        doubleBlink = Math.random() < 0.25
      }
      let lid = 1
      if (blinkStart >= 0) {
        const total = doubleBlink ? 0.36 : 0.15
        const p = (t - blinkStart) / total
        if (p >= 1) {
          blinkStart = -1
          nextBlink = t + 2 + Math.random() * 3.2
        } else {
          const local = doubleBlink ? (p < 0.5 ? p * 2 : (p - 0.5) * 2) : p
          lid = 1 - Math.sin(local * Math.PI) * 0.92
        }
      }
      const happy = m === 'happy'
      for (const eye of eyes) eye.scale.y = lid * (happy ? 0.55 : 1)
      mouth.scale.setScalar(happy ? 1.35 : thinking ? 0.75 : 1)

      // sprout: lazy sway, or a little propeller while thinking
      spin = thinking ? spin + dt * 9 : spin * Math.max(0, 1 - dt * 3)
      sprout.rotation.y = spin
      crown.rotation.z = Math.sin(t * 1.7 * speed) * 0.14 - look.x * 0.15
      crown.rotation.x = Math.sin(t * 1.3 * speed + 1) * 0.06

      if (shadow.current) {
        const s = 1 - (root.position.y + 0.06) * 0.9
        shadow.current.style.transform = `translateX(-50%) scale(${s.toFixed(3)})`
        shadow.current.style.opacity = (0.55 * s).toFixed(3)
      }
      renderer.render(scene, camera)
    }
    frame()

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerdown', onClick)
      disposables.forEach((d) => d.dispose())
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [size])

  return (
    <div className={className} style={{ position: 'relative', width: size, height: size }}>
      <div
        ref={shadow}
        aria-hidden
        style={{
          position: 'absolute',
          left: '50%',
          bottom: size * 0.06,
          width: size * 0.42,
          height: size * 0.07,
          borderRadius: '50%',
          background: 'radial-gradient(closest-side, rgba(161,252,12,.35), rgba(0,0,0,0))',
          filter: 'blur(4px)',
          transform: 'translateX(-50%)',
        }}
      />
      <div ref={host} role="img" aria-label="Sprig, the Buckstree assistant" style={{ position: 'relative', width: size, height: size, cursor: 'pointer' }} />
    </div>
  )
}
