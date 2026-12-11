/**
 * Sprig — Buckstree's assistant as a live three.js character.
 * A glossy, perfectly round lime seed (no legs) with a two-leaf sprout. Every motion
 * runs through damped springs, so head turns, gaze, hops and the sprout's
 * follow-through ease in and settle instead of snapping.
 */
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

export type MascotMood = 'idle' | 'thinking' | 'happy' | 'shy' | 'watch'

interface Props {
  size?: number
  mood?: MascotMood
  className?: string
  /** Soft lime pool under Sprig */
  shadow?: boolean
}

/** Critically-ish damped spring: x chases target with velocity v. */
class Spring {
  v = 0
  constructor(
    public x = 0,
    private k = 120,
    private c = 20,
  ) {}
  step(target: number, dt: number) {
    const a = -this.k * (this.x - target) - this.c * this.v
    this.v += a * dt
    this.x += this.v * dt
    return this.x
  }
}

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

function blushTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(255,128,150,0.95)')
  grad.addColorStop(0.55, 'rgba(255,128,150,0.35)')
  grad.addColorStop(1, 'rgba(255,128,150,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function leafGeometry() {
  // A rounded leaf: wide belly, soft pointed tip
  const s = new THREE.Shape()
  s.moveTo(0, 0)
  s.bezierCurveTo(0.16, 0.04, 0.26, 0.2, 0.2, 0.42)
  s.bezierCurveTo(0.16, 0.54, 0.06, 0.62, 0, 0.66)
  s.bezierCurveTo(-0.06, 0.62, -0.16, 0.54, -0.2, 0.42)
  s.bezierCurveTo(-0.26, 0.2, -0.16, 0.04, 0, 0)
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.015, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 6, curveSegments: 32 })
  geo.translate(0, 0, -0.0075)
  geo.computeVertexNormals()
  return geo
}

export default function Mascot3D({ size = 180, mood = 'idle', className, shadow = true }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const shadowEl = useRef<HTMLDivElement>(null)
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
    renderer.toneMapping = THREE.NeutralToneMapping
    renderer.toneMappingExposure = 1.0
    el.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const pmrem = new THREE.PMREMGenerator(renderer)
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = envTex

    const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 50)
    camera.position.set(0, 0.25, 8.2)
    camera.lookAt(0, 0.22, 0)

    const key = new THREE.DirectionalLight(0xffffff, 1.6)
    key.position.set(2.4, 3.6, 4)
    scene.add(key)
    const rim = new THREE.DirectionalLight(0xe4ffb0, 1.2)
    rim.position.set(-3, 1.5, -2.5)
    scene.add(rim)
    scene.add(new THREE.AmbientLight(0xffffff, 0.25))

    const owned: { dispose: () => void }[] = [envTex, pmrem]
    const own = <T extends { dispose: () => void }>(x: T) => (owned.push(x), x)

    // ── Materials ───────────────────────────────────────────────────────
    const skin = own(new THREE.MeshPhysicalMaterial({ color: 0xa1fc0c, roughness: 0.34, clearcoat: 0.6, clearcoatRoughness: 0.28, sheen: 0.7, sheenColor: new THREE.Color(0xf2ffd0), sheenRoughness: 0.45, envMapIntensity: 0.55 }))
    const ink = own(new THREE.MeshPhysicalMaterial({ color: 0x0b1400, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.2 }))
    const white = own(new THREE.MeshBasicMaterial({ color: 0xffffff }))
    const stemMat = own(new THREE.MeshPhysicalMaterial({ color: 0x5a9e0a, roughness: 0.5, clearcoat: 0.3 }))
    const leafMat = own(new THREE.MeshPhysicalMaterial({ color: 0xb9ff4a, roughness: 0.32, clearcoat: 0.5, sheen: 0.6, sheenColor: new THREE.Color(0xf6ffe0), side: THREE.DoubleSide, envMapIntensity: 0.6 }))
    const blushTex = own(blushTexture())
    const blushMat = own(new THREE.MeshBasicMaterial({ map: blushTex, transparent: true, depthWrite: false, opacity: 0.55 }))

    // ── Character ───────────────────────────────────────────────────────
    const root = new THREE.Group()
    scene.add(root)
    const body = new THREE.Group()
    root.add(body)

    const ball = new THREE.Mesh(own(new THREE.SphereGeometry(1, 128, 96)), skin)
    body.add(ball)

    /** Put a face part on the sphere surface, facing outward. */
    const onSurface = (obj: THREE.Object3D, x: number, y: number, lift = 0) => {
      const z = Math.sqrt(Math.max(0, 1 - x * x - y * y))
      const n = new THREE.Vector3(x, y, z).normalize()
      obj.position.copy(n.clone().multiplyScalar(1 + lift))
      obj.lookAt(n.clone().multiplyScalar(3))
      body.add(obj)
      return obj
    }

    const eyeGeo = own(new THREE.SphereGeometry(0.13, 48, 32))
    const glintGeo = own(new THREE.SphereGeometry(0.034, 16, 12))
    const lidGeo = own(new THREE.TorusGeometry(0.1, 0.022, 16, 48, Math.PI))
    const makeEye = (x: number) => {
      const holder = onSurface(new THREE.Group(), x, 0.1, -0.015)
      const open = new THREE.Group()
      const ball = new THREE.Mesh(eyeGeo, ink)
      ball.scale.set(0.9, 1.25, 0.42)
      const glint = new THREE.Mesh(glintGeo, white)
      glint.position.set(0.04, 0.07, 0.05)
      const glint2 = new THREE.Mesh(glintGeo, white)
      glint2.scale.setScalar(0.45)
      glint2.position.set(-0.035, -0.06, 0.05)
      open.add(ball, glint, glint2)
      const closed = new THREE.Mesh(lidGeo, ink)
      closed.position.z = 0.02
      holder.add(open, closed)
      return { holder, open, closed }
    }
    const eyes = [makeEye(-0.3), makeEye(0.3)]

    const mouthPivot = onSurface(new THREE.Group(), 0, -0.17, 0.005)
    const smile = new THREE.Mesh(own(new THREE.TorusGeometry(0.095, 0.024, 16, 48, Math.PI)), ink)
    smile.rotation.z = Math.PI
    const ooh = new THREE.Mesh(own(new THREE.TorusGeometry(0.045, 0.022, 16, 40)), ink)
    mouthPivot.add(smile, ooh)

    const blushGeo = own(new THREE.PlaneGeometry(0.34, 0.2))
    const cheeks = [-0.5, 0.5].map((x) => onSurface(new THREE.Mesh(blushGeo, blushMat), x, -0.06, 0.004))

    // Sprout: curved stem + two rounded leaves, hinged at the crown
    const crown = new THREE.Group()
    crown.position.y = 0.94
    body.add(crown)
    const stemCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.02, 0.14, 0), new THREE.Vector3(-0.01, 0.3, 0)])
    crown.add(new THREE.Mesh(own(new THREE.TubeGeometry(stemCurve, 24, 0.038, 16, false)), stemMat))
    const sprout = new THREE.Group()
    sprout.position.y = 0.3
    crown.add(sprout)
    const leafGeo = own(leafGeometry())
    for (const side of [-1, 1]) {
      const leaf = new THREE.Mesh(leafGeo, leafMat)
      leaf.rotation.set(0.18, side * 0.25, -side * 1.0)
      leaf.scale.setScalar(0.95)
      sprout.add(leaf)
    }

    // ── Interaction ─────────────────────────────────────────────────────
    const pointer = { x: 0, y: 0, movedAt: -10 }
    const clock = new THREE.Clock()
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      pointer.x = THREE.MathUtils.clamp((e.clientX - (r.left + r.width / 2)) / (window.innerWidth / 2), -1, 1)
      pointer.y = THREE.MathUtils.clamp((e.clientY - (r.top + r.height / 2)) / (window.innerHeight / 2), -1, 1)
      pointer.movedAt = clock.elapsedTime
    }
    const hop = new Spring(0, 160, 14)
    const squash = new Spring(0, 260, 16)
    const onClick = () => {
      hop.v += 3.2
      squash.v -= 4
    }
    window.addEventListener('pointermove', onMove)
    el.addEventListener('pointerdown', onClick)

    // Only render while on screen
    let visible = true
    const io = new IntersectionObserver(([entry]) => (visible = entry.isIntersecting))
    io.observe(el)

    // ── Springs & loop ──────────────────────────────────────────────────
    const yaw = new Spring(0, 55, 11)
    const pitch = new Spring(0, 55, 11)
    const gazeX = new Spring(0, 150, 18)
    const gazeY = new Spring(0, 150, 18)
    const lid = new Spring(1, 220, 26)
    const smileS = new Spring(1, 180, 18)
    const oohS = new Spring(0, 180, 18)
    const blush = new Spring(0.55, 60, 14)
    const swayZ = new Spring(0, 70, 5) // underdamped: the sprout overshoots and settles
    const swayX = new Spring(0, 70, 5)
    let spinSpeed = 0
    let spin = 0
    let nextBlink = 1.4
    let blinkAt = -1
    let doubleBlink = false
    let wander = { x: 0, y: 0, until: 0 }
    let nextHappyHop = 0
    let lastYaw = 0
    let raf = 0

    const frame = () => {
      raf = requestAnimationFrame(frame)
      if (!visible) return
      const dt = Math.min(clock.getDelta(), 1 / 30)
      const t = clock.elapsedTime
      const m = moodRef.current
      const pace = reduced ? 0.35 : 1

      // Where to look
      let tx: number
      let ty: number
      if (m === 'thinking') {
        tx = 0.42 + Math.sin(t * 0.9) * 0.1
        ty = -0.32 + Math.cos(t * 0.7) * 0.05
      } else if (m === 'watch') {
        tx = -0.5
        ty = 0.12 + Math.sin(t * 0.8) * 0.03
      } else if (m === 'shy') {
        tx = 0.55
        ty = 0.28
      } else if (t - pointer.movedAt < 2.5) {
        tx = pointer.x * 0.6
        ty = pointer.y * 0.38
      } else {
        // Idle: glance around on its own
        if (t > wander.until) wander = { x: (Math.random() - 0.5) * 0.9, y: (Math.random() - 0.6) * 0.4, until: t + 1.6 + Math.random() * 2.4 }
        tx = wander.x
        ty = wander.y
      }
      // Eyes lead, head follows
      gazeX.step(tx, dt)
      gazeY.step(ty, dt)
      root.rotation.y = yaw.step(tx * 0.85, dt)
      root.rotation.x = pitch.step(ty * 0.55, dt)
      root.rotation.z = -yaw.x * 0.08 + Math.sin(t * 1.1 * pace) * 0.015
      // The pupils lead the head a little: they show what the head hasn't caught up to yet
      const eyeShiftX = (gazeX.x - yaw.x / 0.85) * 0.09 + gazeX.x * 0.03
      const eyeShiftY = -(gazeY.x - pitch.x / 0.55) * 0.06 - gazeY.x * 0.02
      for (const e of eyes) {
        e.open.position.x = THREE.MathUtils.clamp(eyeShiftX, -0.04, 0.04)
        e.open.position.y = THREE.MathUtils.clamp(eyeShiftY, -0.03, 0.03)
      }

      // Body: breathe, bob, hop, squash & stretch
      if (m === 'happy' && t > nextHappyHop) {
        hop.v += 2.2
        squash.v -= 2.5
        nextHappyHop = t + 1.3
      }
      hop.step(0, dt)
      if (hop.x < 0) {
        hop.x = 0
        if (hop.v < -0.5) squash.v -= Math.min(5, -hop.v * 1.4)
        hop.v = 0
      }
      squash.step(0, dt)
      const breathe = Math.sin(t * 2.2 * pace) * 0.018
      const bob = Math.sin(t * (m === 'thinking' ? 2.8 : 1.6) * pace) * 0.045
      root.position.y = bob + hop.x
      const sy = 1 + breathe + squash.x * 0.6
      const sxz = 1 - breathe * 0.6 - squash.x * 0.35
      body.scale.set(sxz, sy, sxz)

      // Eyes: blink (sometimes twice), close when shy, ^^ when happy
      if (blinkAt < 0 && t > nextBlink) {
        blinkAt = t
        doubleBlink = Math.random() < 0.22
      }
      let blinkLid = 1
      if (blinkAt >= 0) {
        const one = 0.22
        const local = t - blinkAt
        const phase = doubleBlink && local > one ? local - one : local
        // fast close, slower open
        blinkLid = phase < 0.07 ? 1 - smoothstep(0, 0.07, phase) : smoothstep(0.07, one, phase)
        if (local > (doubleBlink ? one * 2 : one)) {
          blinkAt = -1
          nextBlink = t + 2.2 + Math.random() * 3
        }
      }
      const lidTarget = m === 'shy' || m === 'happy' ? 0 : 1
      lid.step(lidTarget, dt)
      const open = Math.min(Math.max(lid.x, 0), blinkLid)
      const closedArc = 1 - smoothstep(0.05, 0.4, open)
      for (const e of eyes) {
        e.open.scale.set(1, Math.max(0.02, open), 1)
        e.closed.scale.setScalar(Math.max(0.001, closedArc))
        e.closed.rotation.z = m === 'happy' ? 0 : Math.PI // ∩ when happy, ∪ when resting
      }

      // Mouth & cheeks
      smileS.step(m === 'thinking' ? 0.6 : m === 'happy' ? 1.45 : m === 'shy' ? 0.7 : 1, dt)
      oohS.step(m === 'thinking' ? 1 : 0, dt)
      smile.scale.setScalar(Math.max(0.001, smileS.x * (1 - oohS.x * 0.9)))
      ooh.scale.setScalar(Math.max(0.001, oohS.x))
      blush.step(m === 'shy' ? 1 : m === 'happy' ? 0.85 : 0.5, dt)
      blushMat.opacity = THREE.MathUtils.clamp(blush.x, 0, 1)
      for (const c of cheeks) c.scale.setScalar(0.9 + blush.x * 0.25)

      // Sprout: follow-through from head turns + breeze, propeller when thinking
      const yawVel = (yaw.x - lastYaw) / Math.max(dt, 1e-4)
      lastYaw = yaw.x
      crown.rotation.z = swayZ.step(-yawVel * 0.05 + Math.sin(t * 1.4 * pace) * 0.1, dt)
      crown.rotation.x = swayX.step(-hop.v * 0.08 + Math.sin(t * 1.1 * pace + 1) * 0.05, dt)
      spinSpeed += ((m === 'thinking' ? 7 : 0) - spinSpeed) * Math.min(1, dt * 2.5)
      spin += spinSpeed * dt
      // Ease the propeller back to rest facing forward
      if (m !== 'thinking') spin += (Math.round(spin / Math.PI) * Math.PI - spin) * Math.min(1, dt * 3)
      sprout.rotation.y = spin

      if (shadowEl.current) {
        const s = 1 - (root.position.y + 0.05) * 0.8
        shadowEl.current.style.transform = `translateX(-50%) scale(${s.toFixed(3)}, ${(s * (1 - squash.x * 0.3)).toFixed(3)})`
        shadowEl.current.style.opacity = (0.6 * s).toFixed(3)
      }
      renderer.render(scene, camera)
    }
    frame()

    return () => {
      cancelAnimationFrame(raf)
      io.disconnect()
      window.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerdown', onClick)
      scene.traverse((o) => (o as THREE.Mesh).geometry?.dispose?.())
      owned.forEach((d) => d.dispose())
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [size])

  return (
    <div className={className} style={{ position: 'relative', width: size, height: size }}>
      {shadow && (
        <div
          ref={shadowEl}
          aria-hidden
          style={{
            position: 'absolute',
            left: '50%',
            bottom: size * 0.11,
            width: size * 0.38,
            height: size * 0.06,
            borderRadius: '50%',
            background: 'radial-gradient(closest-side, rgba(161,252,12,.32), rgba(0,0,0,0))',
            filter: 'blur(5px)',
            transform: 'translateX(-50%)',
          }}
        />
      )}
      <div ref={host} role="img" aria-label="Sprig, the Buckstree assistant" style={{ position: 'relative', width: size, height: size, cursor: 'pointer' }} />
    </div>
  )
}
