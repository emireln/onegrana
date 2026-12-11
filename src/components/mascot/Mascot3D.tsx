/**
 * Tri — Buckstree's assistant as a live three.js character.
 *
 * Look: a round seed with a painted body shader instead of a flat colour:
 * a moss-to-lime gradient, ambient occlusion computed in the shader (under
 * the body, in the eye sockets, at the sprout and the mouth), a fresnel
 * rim, and cheeks that blush on demand. Glossy bean eyes with flat
 * highlights. ACES tone mapping keeps the lime from blowing out.
 *
 * Motion: every channel runs through a damped spring, so head turns, hops
 * and the sprout's follow-through ease in and settle instead of snapping.
 */
import { getT } from '@/i18n'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

export type MascotMood = 'idle' | 'thinking' | 'happy' | 'shy' | 'watch'

interface Props {
  size?: number
  mood?: MascotMood
  className?: string
  /** Soft contact shadow under Tri */
  shadow?: boolean
}

class Spring {
  v = 0
  constructor(
    public x = 0,
    private k = 120,
    private c = 20,
  ) {}
  step(target: number, dt: number) {
    this.v += (-this.k * (this.x - target) - this.c * this.v) * dt
    this.x += this.v * dt
    return this.x
  }
}

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Point on the unit sphere's front at screen-ish (x, y). */
const surface = (x: number, y: number) => new THREE.Vector3(x, y, Math.sqrt(Math.max(0, 1 - x * x - y * y))).normalize()

// Face layout, in body space
const EYE_X = 0.29
const EYE_Y = 0.12
const MOUTH = surface(0, -0.16)
const EYE_L = surface(-EYE_X, EYE_Y)
const EYE_R = surface(EYE_X, EYE_Y)

function leafGeometry() {
  const s = new THREE.Shape()
  s.moveTo(0, 0)
  s.bezierCurveTo(0.16, 0.04, 0.26, 0.2, 0.2, 0.42)
  s.bezierCurveTo(0.16, 0.54, 0.06, 0.62, 0, 0.66)
  s.bezierCurveTo(-0.06, 0.62, -0.16, 0.54, -0.2, 0.42)
  s.bezierCurveTo(-0.26, 0.2, -0.16, 0.04, 0, 0)
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.028, bevelSize: 0.028, bevelSegments: 8, curveSegments: 40 })
  geo.translate(0, 0, -0.006)
  geo.computeVertexNormals()
  return geo
}

/** Body material: physical BRDF + painted gradient, shader AO, rim and blush. */
function bodyMaterial() {
  const uniforms = {
    uTop: { value: new THREE.Color('#9ddb2a') },
    uBottom: { value: new THREE.Color('#2d740c') },
    uBlushColor: { value: new THREE.Color('#ff7d8f') },
    uBlush: { value: 0.5 },
    uRim: { value: new THREE.Color('#e9ffc2') },
    uEyeL: { value: EYE_L.clone() },
    uEyeR: { value: EYE_R.clone() },
    uMouth: { value: MOUTH.clone() },
  }
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.5, clearcoat: 0.22, clearcoatRoughness: 0.28, envMapIntensity: 0.22 })
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vObj;
        uniform vec3 uTop, uBottom, uBlushColor, uRim, uEyeL, uEyeR, uMouth;
        uniform float uBlush;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // Painted gradient: deep moss underneath, sunlit lime on top
        float hgt = smoothstep(-0.95, 0.9, vObj.y);
        vec3 paint = mix(uBottom, uTop, hgt);
        // Cheeks: soft pink pools on the front of the face
        float front = smoothstep(0.2, 0.6, vObj.z);
        float cheek = exp(-dot(vObj.xy - vec2(-0.52, -0.06), vObj.xy - vec2(-0.52, -0.06)) / 0.012)
                    + exp(-dot(vObj.xy - vec2(0.52, -0.06), vObj.xy - vec2(0.52, -0.06)) / 0.012);
        paint = mix(paint, uBlushColor, clamp(cheek * front * uBlush * 0.75, 0.0, 1.0));
        diffuseColor.rgb *= paint;`,
      )
      .replace(
        '#include <aomap_fragment>',
        `// Ambient occlusion where the body tucks in or parts meet it
        float ao = 1.0;
        ao *= mix(0.22, 1.0, smoothstep(-1.0, -0.2, vObj.y));
        ao *= mix(0.5, 1.0, smoothstep(0.1, 0.2, distance(vObj, uEyeL)));
        ao *= mix(0.5, 1.0, smoothstep(0.1, 0.2, distance(vObj, uEyeR)));
        ao *= mix(0.72, 1.0, smoothstep(0.05, 0.13, distance(vObj, uMouth)));
        ao *= mix(0.45, 1.0, smoothstep(0.04, 0.24, distance(vObj, vec3(0.0, 1.0, 0.0))));
        reflectedLight.indirectDiffuse *= ao;
        reflectedLight.indirectSpecular *= ao;
        reflectedLight.directDiffuse *= mix(1.0, ao, 0.55);
        reflectedLight.directSpecular *= mix(1.0, ao, 0.4);`,
      )
      .replace(
        '#include <opaque_fragment>',
        `// Fresnel rim, softened where occluded
        float fres = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.2);
        outgoingLight += uRim * fres * 0.32 * ao;
        #include <opaque_fragment>`,
      )
  }
  return { mat, uniforms }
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
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 0.86
    el.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const pmrem = new THREE.PMREMGenerator(renderer)
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = envTex

    const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 50)
    camera.position.set(0, 0.25, 8.2)
    camera.lookAt(0, 0.22, 0)

    // Warm key from top-left, cool dim fill, green-tinted bounce, back rim
    const key = new THREE.DirectionalLight(0xfff1dc, 1.8)
    key.position.set(-2.6, 3.4, 3.6)
    scene.add(key)
    const fill = new THREE.DirectionalLight(0xcfe3ff, 0.35)
    fill.position.set(3.5, 0.5, 2.5)
    scene.add(fill)
    const rim = new THREE.DirectionalLight(0xe8ffc0, 1.4)
    rim.position.set(2.5, 2, -3)
    scene.add(rim)
    scene.add(new THREE.HemisphereLight(0xeaffd6, 0x13200a, 0.25))

    const owned: { dispose: () => void }[] = [envTex, pmrem]
    const own = <T extends { dispose: () => void }>(x: T) => (owned.push(x), x)

    // ── Materials ───────────────────────────────────────────────────────
    const { mat: skin, uniforms: skinU } = bodyMaterial()
    own(skin)
    const ink = own(new THREE.MeshStandardMaterial({ color: 0x0d1306, roughness: 0.22, metalness: 0, envMapIntensity: 0.55 }))
    const glint = own(new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }))
    const stemMat = own(new THREE.MeshStandardMaterial({ color: 0x4d8a14, roughness: 0.6 }))
    const leafMat = own(new THREE.MeshPhysicalMaterial({ color: 0x8fd32a, roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.4, side: THREE.DoubleSide, envMapIntensity: 0.35 }))

    // ── Character ───────────────────────────────────────────────────────
    const root = new THREE.Group()
    scene.add(root)
    const body = new THREE.Group()
    root.add(body)
    body.add(new THREE.Mesh(own(new THREE.SphereGeometry(1, 128, 96)), skin))

    /** A face part sitting on the sphere, its local +z along the surface normal. */
    const mount = (n: THREE.Vector3, lift = 0) => {
      const g = new THREE.Group()
      g.position.copy(n.clone().multiplyScalar(1 + lift))
      g.lookAt(n.clone().multiplyScalar(3))
      body.add(g)
      return g
    }

    // Eyes: glossy beans set into the face, flat highlights, a ∩ arc for happy
    const EW = 0.1
    const EH = 0.142
    const ED = 0.058
    const eyeGeo = own(new THREE.SphereGeometry(1, 64, 48))
    const glintGeo = own(new THREE.CircleGeometry(1, 40))
    const arcGeo = own(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.085, -0.03, 0), new THREE.Vector3(0, 0.09, 0), new THREE.Vector3(0.085, -0.03, 0)), 32, 0.02, 12, false))
    const capGeo = own(new THREE.SphereGeometry(0.02, 16, 12))
    const onEye = (x: number, y: number) => ED * Math.sqrt(Math.max(0, 1 - (x / EW) ** 2 - (y / EH) ** 2)) + 0.002
    const makeEye = (n: THREE.Vector3) => {
      const holder = mount(n, -0.02)
      const open = new THREE.Group()
      const bean = new THREE.Mesh(eyeGeo, ink)
      bean.scale.set(EW, EH, ED)
      const g1 = new THREE.Mesh(glintGeo, glint)
      g1.scale.setScalar(0.03)
      g1.position.set(0.03, 0.05, onEye(0.03, 0.05))
      const g2 = new THREE.Mesh(glintGeo, glint)
      g2.scale.setScalar(0.011)
      g2.position.set(-0.028, -0.05, onEye(-0.028, -0.05))
      open.add(bean, g1, g2)
      const arc = new THREE.Group()
      arc.add(new THREE.Mesh(arcGeo, ink))
      for (const sx of [-0.085, 0.085]) {
        const cap = new THREE.Mesh(capGeo, ink)
        cap.position.set(sx, -0.03, 0)
        arc.add(cap)
      }
      arc.position.z = 0.03
      holder.add(open, arc)
      return { open, arc }
    }
    const eyes = [makeEye(EYE_L), makeEye(EYE_R)]

    // Mouth: a soft smile that can shrink into an "o"
    const mouth = mount(MOUTH, 0.004)
    const smileGeo = own(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.075, 0.012, 0), new THREE.Vector3(0, -0.07, 0), new THREE.Vector3(0.075, 0.012, 0)), 32, 0.017, 12, false))
    const smile = new THREE.Group()
    smile.add(new THREE.Mesh(smileGeo, ink))
    for (const sx of [-0.075, 0.075]) {
      const cap = new THREE.Mesh(own(new THREE.SphereGeometry(0.017, 16, 12)), ink)
      cap.position.set(sx, 0.012, 0)
      smile.add(cap)
    }
    const ooh = new THREE.Mesh(own(new THREE.TorusGeometry(0.04, 0.017, 16, 48)), ink)
    mouth.add(smile, ooh)

    // Sprout: curved stem + two rounded leaves, hinged at the crown
    const crown = new THREE.Group()
    crown.position.y = 0.96
    body.add(crown)
    const stemCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.04, 0), new THREE.Vector3(0.02, 0.14, 0), new THREE.Vector3(-0.01, 0.3, 0)])
    crown.add(new THREE.Mesh(own(new THREE.TubeGeometry(stemCurve, 24, 0.036, 16, false)), stemMat))
    const sprout = new THREE.Group()
    sprout.position.y = 0.3
    crown.add(sprout)
    const leafGeo = own(leafGeometry())
    for (const side of [-1, 1]) {
      const leaf = new THREE.Mesh(leafGeo, leafMat)
      leaf.rotation.set(0.18, side * 0.25, -side * 1.0)
      leaf.scale.setScalar(0.92)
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

    let visible = true
    const io = new IntersectionObserver(([entry]) => (visible = entry.isIntersecting))
    io.observe(el)

    // ── Springs & loop ──────────────────────────────────────────────────
    const yaw = new Spring(0, 50, 11)
    const pitch = new Spring(0, 50, 11)
    const joy = new Spring(0, 160, 22) // 1 = eyes closed into ∩ arcs
    const smileS = new Spring(1, 180, 18)
    const oohS = new Spring(0, 180, 18)
    const blush = new Spring(0.45, 60, 14)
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

      // Where to look: the whole head turns, the face stays composed
      let tx: number
      let ty: number
      if (m === 'thinking') {
        tx = 0.38 + Math.sin(t * 0.9) * 0.08
        ty = -0.3 + Math.cos(t * 0.7) * 0.05
      } else if (m === 'watch') {
        tx = -0.45
        ty = 0.1 + Math.sin(t * 0.8) * 0.03
      } else if (m === 'shy') {
        tx = 0.5
        ty = 0.25
      } else if (t - pointer.movedAt < 2.5) {
        tx = pointer.x * 0.6
        ty = pointer.y * 0.36
      } else {
        if (t > wander.until) wander = { x: (Math.random() - 0.5) * 0.8, y: (Math.random() - 0.6) * 0.35, until: t + 1.8 + Math.random() * 2.6 }
        tx = wander.x
        ty = wander.y
      }
      root.rotation.y = yaw.step(tx * 0.85, dt)
      root.rotation.x = pitch.step(ty * 0.55, dt)
      root.rotation.z = -yaw.x * 0.08 + Math.sin(t * 1.1 * pace) * 0.015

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
      const breathe = Math.sin(t * 2.2 * pace) * 0.016
      const bob = Math.sin(t * (m === 'thinking' ? 2.8 : 1.6) * pace) * 0.04
      root.position.y = bob + hop.x
      const sy = 1 + breathe + squash.x * 0.6
      const sxz = 1 - breathe * 0.6 - squash.x * 0.35
      body.scale.set(sxz, sy, sxz)

      // Blink: fast close, slower open, sometimes twice
      if (blinkAt < 0 && t > nextBlink) {
        blinkAt = t
        doubleBlink = Math.random() < 0.22
      }
      let lid = 1
      if (blinkAt >= 0) {
        const one = 0.24
        const local = t - blinkAt
        const phase = doubleBlink && local > one ? local - one : local
        lid = phase < 0.08 ? 1 - smoothstep(0, 0.08, phase) : smoothstep(0.08, one, phase)
        if (local > (doubleBlink ? one * 2 : one)) {
          blinkAt = -1
          nextBlink = t + 2.4 + Math.random() * 3
        }
      }
      joy.step(m === 'happy' || m === 'shy' ? 1 : 0, dt)
      const j = THREE.MathUtils.clamp(joy.x, 0, 1)
      for (const e of eyes) {
        e.open.scale.set(1, Math.max(0.001, Math.max(0.07, lid) * (1 - j)), 1)
        e.arc.scale.setScalar(Math.max(0.001, j))
      }

      // Mouth & cheeks
      smileS.step(m === 'thinking' ? 0.55 : m === 'happy' ? 1.35 : m === 'shy' ? 0.7 : 1, dt)
      oohS.step(m === 'thinking' ? 1 : 0, dt)
      smile.scale.set(Math.max(0.001, smileS.x * (1 - oohS.x)), Math.max(0.001, (0.6 + smileS.x * 0.4) * (1 - oohS.x)), 1)
      ooh.scale.setScalar(Math.max(0.001, oohS.x))
      skinU.uBlush.value = THREE.MathUtils.clamp(blush.step(m === 'shy' ? 1 : m === 'happy' ? 0.8 : 0.45, dt), 0, 1)

      // Sprout: follow-through from head turns + breeze, propeller when thinking
      const yawVel = (yaw.x - lastYaw) / Math.max(dt, 1e-4)
      lastYaw = yaw.x
      crown.rotation.z = swayZ.step(-yawVel * 0.05 + Math.sin(t * 1.4 * pace) * 0.09, dt)
      crown.rotation.x = swayX.step(-hop.v * 0.08 + Math.sin(t * 1.1 * pace + 1) * 0.05, dt)
      spinSpeed += ((m === 'thinking' ? 7 : 0) - spinSpeed) * Math.min(1, dt * 2.5)
      spin += spinSpeed * dt
      if (m !== 'thinking') spin += (Math.round(spin / Math.PI) * Math.PI - spin) * Math.min(1, dt * 3)
      sprout.rotation.y = spin

      if (shadowEl.current) {
        const s = 1 - (root.position.y + 0.04) * 0.8
        shadowEl.current.style.transform = `translateX(-50%) scale(${s.toFixed(3)}, ${(s * (1 - squash.x * 0.3)).toFixed(3)})`
        shadowEl.current.style.opacity = (0.85 * s).toFixed(3)
      }
      renderer.render(scene, camera)
    }
    frame()

    return () => {
      cancelAnimationFrame(raf)
      io.disconnect()
      window.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerdown', onClick)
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
            bottom: size * 0.17,
            width: size * 0.34,
            height: size * 0.05,
            borderRadius: '50%',
            background: 'radial-gradient(closest-side, rgba(0,0,0,.55), rgba(0,0,0,0))',
            filter: 'blur(4px)',
            transform: 'translateX(-50%)',
          }}
        />
      )}
      <div ref={host} role="img" aria-label={getT()('mascot.label', { name: 'Tri' })} style={{ position: 'relative', width: size, height: size, cursor: 'pointer' }} />
    </div>
  )
}
