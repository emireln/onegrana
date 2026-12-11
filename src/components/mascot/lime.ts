/**
 * Tri, the lime mascot: a soft-body vinyl head with SDF eyes and white
 * glasses, rendered with three.js.
 *
 * Interaction: follows the cursor, hops and smiles (^ ^) on hover, squishes
 * (> <) when poked or held, and three quick pokes make it dizzy (@ @).
 * Geometry is built once and shared by every instance; each instance owns
 * its renderer and materials and frees them in dispose().
 */
import * as THREE from 'three'

export type MascotMood = 'idle' | 'thinking' | 'happy' | 'shy' | 'watch'
type State = 'idle' | 'hover' | 'press' | 'squish' | 'dizzy' | 'recover'

/** Eye modes understood by the head shader */
const EYE = { pill: 0, happy: 1, squish: 2, dizzy: 3, focused: 4 } as const

const HEAD_RX = 1.07
const HEAD_RY = 0.96
const HEAD_RZ = 0.88
const SQUASH_ANCHOR_Y = -0.84
const FACE_OFFSET_Y = 0.105

const { clamp, lerp, smoothstep } = THREE.MathUtils

// ── Shared geometry ─────────────────────────────────────────────────────

/** Smooth squircle/mochi head profile: no seams or cusps on any axis plane. */
function sculptHeadVertex(nx: number, ny: number, nz: number, target: THREE.Vector3) {
  const nx2 = nx * nx
  const ny2 = ny * ny
  const nz2 = nz * nz
  const octant = nx2 * ny2 + ny2 * nz2 + nz2 * nx2
  let x = nx * (1 + 0.22 * octant)
  let y = ny * (1 + 0.16 * octant)
  let z = nz * (1 + 0.14 * octant)

  const cheekPlump = 1 + 0.052 * Math.exp(-Math.pow((ny + 0.2) / 0.56, 2))
  const crownTaper = 1 - 0.024 * smoothstep(ny, 0.22, 0.95)
  x *= HEAD_RX * cheekPlump * crownTaper
  y *= HEAD_RY
  z *= HEAD_RZ * (1 + 0.032 * Math.exp(-Math.pow((ny + 0.16) / 0.56, 2)))

  const bottomCushion = smoothstep(-ny, 0.54, 1)
  y += bottomCushion * 0.048
  x *= 1 + bottomCushion * 0.026
  z *= 1 + bottomCushion * 0.02

  // Face plane sits slightly back so the glasses rest on it
  const frontMask = smoothstep(nz, 0.24, 0.94) * Math.exp(-Math.pow((ny - 0.08) / 0.64, 2))
  z -= frontMask * 0.036
  return target.set(x, y, z)
}

/** Normal taken on the unit sphere so shared vertices get identical normals. */
function sculptHeadNormal(nx: number, ny: number, nz: number, target: THREE.Vector3) {
  const n = new THREE.Vector3(nx, ny, nz).normalize()
  const helper = Math.abs(n.y) < 0.92 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)
  const t1 = new THREE.Vector3().crossVectors(helper, n).normalize()
  const t2 = new THREE.Vector3().crossVectors(n, t1).normalize()
  const eps = 0.0015
  const p0 = sculptHeadVertex(n.x, n.y, n.z, new THREE.Vector3())
  const n1 = n.clone().addScaledVector(t1, eps).normalize()
  const p1 = sculptHeadVertex(n1.x, n1.y, n1.z, new THREE.Vector3())
  const n2 = n.clone().addScaledVector(t2, eps).normalize()
  const p2 = sculptHeadVertex(n2.x, n2.y, n2.z, new THREE.Vector3())
  target.crossVectors(p1.sub(p0), p2.sub(p0)).normalize()
  if (target.dot(n) < 0) target.negate()
  return target
}

interface LoftOptions {
  tubularSegments?: number
  radialSegments?: number
  closed?: boolean
  capStart?: boolean
  capEnd?: boolean
  squirclePower?: number
  initialBinormal?: THREE.Vector3
  radiusFn?: (u: number) => { rx: number; ry: number }
}

/** Tube with a squircle cross-section, framed by parallel transport. */
function loftGeometry(curve: THREE.Curve<THREE.Vector3>, o: LoftOptions = {}) {
  const {
    tubularSegments = 64,
    radialSegments = 24,
    closed = false,
    capStart = false,
    capEnd = false,
    squirclePower = 1,
    initialBinormal = new THREE.Vector3(0, 0, 1),
    radiusFn = () => ({ rx: 0.06, ry: 0.06 }),
  } = o

  const points: THREE.Vector3[] = []
  const tangents: THREE.Vector3[] = []
  const radii: { rx: number; ry: number }[] = []
  for (let i = 0; i <= tubularSegments; i++) {
    const u = i / tubularSegments
    points.push(curve.getPointAt(u))
    tangents.push(curve.getTangentAt(u).normalize())
    radii.push(radiusFn(u))
  }

  const capSteps = 8
  if (!closed && capStart) {
    const p = points[0].clone()
    const tn = tangents[0].clone()
    const r = radii[0]
    const len = Math.min(r.rx, r.ry) * 0.85
    const pts: THREE.Vector3[] = []
    const tans: THREE.Vector3[] = []
    const rads: { rx: number; ry: number }[] = []
    for (let c = capSteps; c >= 1; c--) {
      const a = (c / capSteps) * (Math.PI / 2)
      const s = Math.max(0.002, Math.cos(a))
      pts.push(p.clone().addScaledVector(tn, -Math.sin(a) * len))
      tans.push(tn.clone())
      rads.push({ rx: r.rx * s, ry: r.ry * s })
    }
    points.unshift(...pts)
    tangents.unshift(...tans)
    radii.unshift(...rads)
  }
  if (!closed && capEnd) {
    const p = points[points.length - 1].clone()
    const tn = tangents[points.length - 1].clone()
    const r = radii[radii.length - 1]
    const len = Math.min(r.rx, r.ry) * 0.85
    for (let c = 1; c <= capSteps; c++) {
      const a = (c / capSteps) * (Math.PI / 2)
      const s = Math.max(0.002, Math.cos(a))
      points.push(p.clone().addScaledVector(tn, Math.sin(a) * len))
      tangents.push(tn.clone())
      radii.push({ rx: r.rx * s, ry: r.ry * s })
    }
  }

  const count = points.length
  const normals: THREE.Vector3[] = new Array(count)
  const binormals: THREE.Vector3[] = new Array(count)
  let B = initialBinormal.clone().normalize()
  if (Math.abs(B.dot(tangents[0])) > 0.95) B.set(0, 1, 0)
  let N = new THREE.Vector3().crossVectors(B, tangents[0]).normalize()
  B = new THREE.Vector3().crossVectors(tangents[0], N).normalize()
  normals[0] = N.clone()
  binormals[0] = B.clone()
  const q = new THREE.Quaternion()
  for (let i = 1; i < count; i++) {
    q.setFromUnitVectors(tangents[i - 1], tangents[i])
    N = normals[i - 1].clone().applyQuaternion(q).normalize()
    N.addScaledVector(tangents[i], -N.dot(tangents[i])).normalize()
    normals[i] = N
    binormals[i] = new THREE.Vector3().crossVectors(tangents[i], N).normalize()
  }
  if (closed) {
    const endN = normals[count - 1]
    const startN = normals[0]
    let twist = Math.acos(clamp(startN.dot(endN), -1, 1))
    if (tangents[0].dot(new THREE.Vector3().crossVectors(startN, endN)) > 0) twist = -twist
    for (let i = 1; i < count; i++) {
      const rq = new THREE.Quaternion().setFromAxisAngle(tangents[i], (twist * i) / (count - 1))
      normals[i].applyQuaternion(rq).normalize()
      binormals[i].applyQuaternion(rq).normalize()
    }
  }

  const spow = (v: number, p: number) => Math.sign(v) * Math.pow(Math.abs(v), p)
  const vertices: number[] = []
  const indices: number[] = []
  for (let i = 0; i < count; i++) {
    const pt = points[i]
    const ni = normals[i]
    const bi = binormals[i]
    const { rx, ry } = radii[i]
    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2
      const cx = spow(Math.cos(v), squirclePower) * rx
      const cy = spow(Math.sin(v), squirclePower) * ry
      vertices.push(pt.x + ni.x * cx + bi.x * cy, pt.y + ni.y * cx + bi.y * cy, pt.z + ni.z * cx + bi.z * cy)
    }
  }
  for (let i = 0; i < count - 1; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = (radialSegments + 1) * i + j
      const b = (radialSegments + 1) * (i + 1) + j
      const c = (radialSegments + 1) * (i + 1) + j + 1
      const d = (radialSegments + 1) * i + j + 1
      indices.push(a, d, b, b, d, c)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setIndex(indices)
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geo.computeVertexNormals()
  return geo
}

/** Curved lens surface that follows the glasses' wrap, never cutting across the eyes. */
function curvedLensGeometry(rim: THREE.Curve<THREE.Vector3>, side: number, wrapZ: (x: number) => number) {
  const angularSteps = 72
  const rings = 8
  const perimeter: THREE.Vector3[] = []
  let cx = 0
  let cy = 0
  for (let j = 0; j < angularSteps; j++) {
    const p = rim.getPointAt(j / angularSteps)
    perimeter.push(p)
    cx += p.x
    cy += p.y
  }
  cx /= angularSteps
  cy /= angularSteps

  const vertices: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const push = (x: number, y: number) => {
    vertices.push(x, y, wrapZ(x) + 0.004)
    uvs.push((x * side - 0.12) / 0.78, (y + 0.34) / 0.6)
  }
  push(cx, cy)
  for (let r = 1; r <= rings; r++) {
    const f = (r / rings) * 0.96
    for (let j = 0; j < angularSteps; j++) push(lerp(cx, perimeter[j].x, f), lerp(cy, perimeter[j].y, f))
  }
  for (let j = 0; j < angularSteps; j++) indices.push(0, 1 + j, 1 + ((j + 1) % angularSteps))
  for (let r = 1; r < rings; r++) {
    const a = 1 + (r - 1) * angularSteps
    const b = 1 + r * angularSteps
    for (let j = 0; j < angularSteps; j++) {
      const n = (j + 1) % angularSteps
      indices.push(a + j, b + j, b + n, a + j, b + n, a + n)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setIndex(indices)
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.computeVertexNormals()
  return geo
}

interface SharedGeometry {
  head: THREE.BufferGeometry
  frame: THREE.BufferGeometry[]
  lenses: THREE.BufferGeometry[]
  sparkle: THREE.BufferGeometry
}

let shared: SharedGeometry | null = null

function geometry(): SharedGeometry {
  if (shared) return shared

  const head = new THREE.IcosahedronGeometry(1, 22)
  const pos = head.attributes.position
  const normals = new Float32Array(pos.count * 3)
  const v = new THREE.Vector3()
  const p = new THREE.Vector3()
  const n = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize()
    sculptHeadVertex(v.x, v.y, v.z, p)
    sculptHeadNormal(v.x, v.y, v.z, n)
    pos.setXYZ(i, p.x, p.y, p.z)
    normals.set([n.x, n.y, n.z], i * 3)
  }
  head.setAttribute('normal', new THREE.BufferAttribute(normals, 3))

  const wrapZ = (x: number) => 0.885 - 0.275 * x * x
  const frame: THREE.BufferGeometry[] = []
  const lenses: THREE.BufferGeometry[] = []
  const rimPoints: [number, number][] = [
    [0.14, 0.192],
    [0.485, 0.254],
    [0.855, 0.2],
    [0.895, -0.022],
    [0.77, -0.28],
    [0.485, -0.335],
    [0.21, -0.252],
    [0.12, -0.01],
  ]
  for (const side of [1, -1]) {
    const pts = rimPoints.map(([rx, ry]) => new THREE.Vector3(rx * side, ry, wrapZ(rx * side)))
    if (side < 0) pts.reverse()
    const rim = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.48)
    frame.push(
      loftGeometry(rim, {
        tubularSegments: 160,
        radialSegments: 36,
        closed: true,
        squirclePower: 0.58,
        radiusFn: (u) => {
          const brow = smoothstep(rim.getPointAt(u).y, 0.02, 0.25) * 0.016
          return { rx: 0.068 + brow, ry: 0.048 + brow * 0.35 }
        },
      }),
    )
    lenses.push(curvedLensGeometry(rim, side, wrapZ))
  }

  // Bridge ends inside the rims' inner walls so it never shows through the lenses
  const bridge = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.135, 0.184, wrapZ(-0.135)),
    new THREE.Vector3(-0.065, 0.194, wrapZ(-0.065) + 0.004),
    new THREE.Vector3(0, 0.197, wrapZ(0) + 0.006),
    new THREE.Vector3(0.065, 0.194, wrapZ(0.065) + 0.004),
    new THREE.Vector3(0.135, 0.184, wrapZ(0.135)),
  ])
  frame.push(loftGeometry(bridge, { tubularSegments: 48, radialSegments: 32, squirclePower: 0.6, radiusFn: () => ({ rx: 0.052, ry: 0.043 }) }))

  for (const side of [1, -1]) {
    const arm = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.905, 0.168, wrapZ(0.895) - 0.01),
      new THREE.Vector3(side * 1.02, 0.144, 0.44),
      new THREE.Vector3(side * 1.098, 0.076, 0.05),
      new THREE.Vector3(side * 1.092, -0.045, -0.3),
      new THREE.Vector3(side * 1.012, -0.2, -0.5),
    ])
    frame.push(
      loftGeometry(arm, {
        tubularSegments: 76,
        radialSegments: 32,
        capEnd: true,
        squirclePower: 0.64,
        initialBinormal: new THREE.Vector3(0, 1, 0),
        radiusFn: (u) => ({ rx: lerp(0.04, 0.034, u), ry: lerp(0.056, 0.05, u) }),
      }),
    )
  }

  shared = { head, frame, lenses, sparkle: new THREE.PlaneGeometry(0.28, 0.28) }
  return shared
}

// ── Materials ───────────────────────────────────────────────────────────

const HEAD_VERTEX = /* glsl */ `
  uniform float uSquash;
  uniform float uJiggle;
  uniform float uBreathe;
  uniform vec2 uPokeDir;
  uniform float uPokeAmt;
  uniform float uSquashAnchorY;
  uniform float uHeadRy;

  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vRestPos;

  vec3 deformHead(vec3 p) {
    vec3 outP = p;
    float yNorm = clamp(outP.y / uHeadRy, -1.0, 1.0);
    float lowBreath = smoothstep(0.65, -0.75, yNorm);
    float breathCheek = 1.0 + uBreathe * (0.72 + 0.38 * lowBreath);
    outP.x *= breathCheek;
    outP.z *= breathCheek;
    outP.y = uSquashAnchorY + (outP.y - uSquashAnchorY) * (1.0 + uBreathe * 0.55);

    float sy = max(0.72, 1.0 + uSquash);
    float invSqrt = 1.0 / sqrt(sy);
    float lowWeight = smoothstep(0.70, -0.75, yNorm);
    float mochiBulge = 1.0 + (invSqrt - 1.0) * (0.86 + 0.24 * lowWeight);
    float jiggleWave = 1.0 + uJiggle * sin(yNorm * 2.2 + 0.6) * 0.036;
    outP.y = uSquashAnchorY + (outP.y - uSquashAnchorY) * sy;
    outP.x *= mochiBulge * jiggleWave;
    outP.z *= mochiBulge * (1.0 - (jiggleWave - 1.0) * 0.32);

    float topFactor = smoothstep(-0.85, 0.95, yNorm);
    outP.x -= uPokeDir.x * uPokeAmt * 0.11 * topFactor;
    outP.y -= max(0.0, uPokeDir.y) * uPokeAmt * 0.055 * topFactor;
    outP.z -= uPokeAmt * 0.065 * exp(-pow((yNorm - uPokeDir.y * 0.45) / 0.72, 2.0));
    return outP;
  }

  void main() {
    vRestPos = position;
    vec3 displaced = deformHead(position);
    vec3 n = normalize(normal);
    vec3 helper = abs(n.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 t1 = normalize(cross(helper, n));
    vec3 t2 = normalize(cross(n, t1));
    float eps = 0.015;
    vec3 dt1 = deformHead(position + t1 * eps) - displaced;
    vec3 dt2 = deformHead(position + t2 * eps) - displaced;
    vec3 deformedNormal = normalize(cross(dt1, dt2));
    if (dot(deformedNormal, n) < 0.0) deformedNormal = -deformedNormal;
    vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
    vNormalView = normalize(normalMatrix * deformedNormal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`

const HEAD_FRAGMENT = /* glsl */ `
  uniform vec3 uColorTop;
  uniform vec3 uColorBase;
  uniform vec3 uColorShadow;
  uniform vec3 uColorDeep;
  uniform vec3 uBounceColor;
  uniform vec3 uRimColor;
  uniform vec3 uBlushColor;
  uniform vec3 uEyeColor;
  uniform vec3 uLightDir;
  uniform int uEyeMode;
  uniform float uBlink;
  uniform float uEyeScale;
  uniform vec2 uEyeOffset;
  uniform float uSpiralAngle;
  uniform float uHappyGlow;
  uniform vec2 uGlassesOffset;
  uniform float uGlassesTilt;
  uniform float uGlassesLift;

  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vRestPos;

  float sdRoundedBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
  }

  float sdSegment(vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a;
    vec2 ba = b - a;
    float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
    return length(pa - ba * h);
  }

  float evalEyeSDF(vec2 facePos) {
    float side = facePos.x < 0.0 ? -1.0 : 1.0;
    vec2 center = vec2(side * 0.445, 0.084) + uEyeOffset;
    vec2 p = (facePos - center) / max(0.7, uEyeScale);
    if (uEyeMode == 0) {
      float halfW = 0.114;
      float halfH = mix(0.205, 0.022, uBlink);
      return sdRoundedBox(p, vec2(halfW, halfH), min(halfW, halfH));
    } else if (uEyeMode == 1) {
      vec2 ap = p - vec2(0.0, -0.052);
      if (ap.y >= 0.0) return abs(length(ap) - 0.126) - 0.036;
      return min(length(ap - vec2(-0.126, 0.0)), length(ap - vec2(0.126, 0.0))) - 0.036;
    } else if (uEyeMode == 2) {
      vec2 sp = vec2(p.x * side, abs(p.y));
      return sdSegment(sp, vec2(-0.078, 0.0), vec2(0.094, 0.102)) - 0.034;
    } else if (uEyeMode == 3) {
      float ang = uSpiralAngle * side;
      vec2 rp = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * p;
      float r = length(rp);
      float theta = atan(rp.y, rp.x);
      float turns = 0.074;
      float n = floor((r - turns * theta / 6.2831853) / turns + 0.5);
      float targetR = max(0.0, (n + theta / 6.2831853) * turns);
      return max(abs(r - targetR) - 0.019, r - 0.148);
    }
    float halfW = 0.114;
    float halfH = mix(0.195, 0.022, uBlink);
    float dPill = sdRoundedBox(p, vec2(halfW, halfH), min(halfW, halfH));
    float browCut = (p.y - 0.075) - (p.x * side) * 0.42;
    return max(dPill, browCut);
  }

  void main() {
    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewDir);
    vec3 L = normalize(uLightDir);

    float ndotl = dot(N, L);
    float wrapDiff = clamp((ndotl + 0.64) / 1.64, 0.0, 1.0);
    float facing = clamp(dot(N, V), 0.0, 1.0);
    float heightGrad = smoothstep(-0.98, 1.12, vRestPos.y);
    vec3 col = mix(uColorShadow, uColorBase, smoothstep(0.08, 0.72, wrapDiff));
    col = mix(col, uColorTop, heightGrad * smoothstep(0.32, 0.96, wrapDiff) * 0.44);
    col = mix(col, uColorShadow, smoothstep(0.14, -0.88, N.y) * 0.36);
    col = mix(col, uBounceColor, pow(1.0 - facing, 2.1) * smoothstep(-0.15, -0.85, N.y) * 0.35);

    vec3 H = normalize(L + V);
    float specBroad = pow(max(dot(N, H), 0.0), 16.0);
    float specTight = pow(max(dot(N, H), 0.0), 48.0);
    col += vec3(0.82, 1.0, 0.20) * (specBroad * 0.22 + specTight * 0.10);
    col = mix(col, uRimColor, pow(1.0 - facing, 2.35) * smoothstep(-0.45, 0.72, N.y) * 0.46);

    // Contact shadow of the glasses
    if (vRestPos.z > 0.12) {
      float ct = cos(-uGlassesTilt);
      float st = sin(-uGlassesTilt);
      vec2 gp = mat2(ct, -st, st, ct) * (vRestPos.xy - vec2(0.0, 0.105) - uGlassesOffset);
      vec2 sp = gp + vec2(-0.020, 0.054 + uGlassesLift * 0.45);
      vec2 symP = vec2(abs(sp.x), sp.y);
      float dLens = sdRoundedBox(symP - vec2(0.478, -0.024), vec2(0.365, 0.292), 0.170);
      float dShadow = min(abs(dLens) - 0.062, sdRoundedBox(sp - vec2(0.0, 0.162), vec2(0.185, 0.056), 0.028));
      float frontFade = smoothstep(0.12, 0.44, vRestPos.z);
      float liftFade = clamp(1.0 - uGlassesLift * 1.8, 0.25, 1.0);
      float mask = (smoothstep(0.052, -0.014, dShadow) * 0.29 + smoothstep(0.145, -0.025, dShadow) * 0.18) * frontFade * liftFade;
      col = mix(col, uColorDeep, mask);
    }

    if (uHappyGlow > 0.01 && vRestPos.z > 0.18) {
      vec2 blushP = vec2(abs(vRestPos.x) - 0.62, vRestPos.y + 0.26);
      float blushMask = smoothstep(0.24, 0.04, length(blushP * vec2(1.0, 1.55))) * smoothstep(0.22, 0.55, vRestPos.z);
      col = mix(col, uBlushColor, blushMask * uHappyGlow * 0.36);
    }

    if (vRestPos.z > 0.20) {
      float dEye = evalEyeSDF(vRestPos.xy);
      float aa = max(fwidth(dEye) * 1.4, 0.0055);
      float eyeAlpha = 1.0 - smoothstep(-aa, aa, dEye);
      col = mix(col, uEyeColor + vec3(0.035, 0.045, 0.055) * specBroad, eyeAlpha);
    }

    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`

const FRAME_VERTEX = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`

const FRAME_FRAGMENT = /* glsl */ `
  uniform vec3 uHighlight;
  uniform vec3 uBaseWhite;
  uniform vec3 uShadowWhite;
  uniform vec3 uBounce;
  uniform vec3 uLightDir;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  void main() {
    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewDir);
    vec3 L = normalize(uLightDir);
    float wrap = clamp((dot(N, L) + 0.56) / 1.56, 0.0, 1.0);
    vec3 col = mix(uShadowWhite, uBaseWhite, smoothstep(0.10, 0.76, wrap));
    float backBounce = smoothstep(0.15, -0.85, N.z) * 0.35 + smoothstep(-0.2, -0.9, N.y) * 0.25;
    col = mix(col, uBounce, clamp(backBounce, 0.0, 0.45) * 0.42);
    float spec = pow(max(dot(N, normalize(L + V)), 0.0), 26.0);
    col = mix(col, uHighlight, clamp(spec * 0.92 + smoothstep(0.52, 0.94, N.y) * 0.48, 0.0, 1.0));
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`

const UV_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const LENS_FRAGMENT = /* glsl */ `
  uniform float uGlintShift;
  varying vec2 vUv;
  void main() {
    float d = (vUv.x * 0.85 - vUv.y) + uGlintShift;
    float sheen = (smoothstep(0.18, 0.0, abs(d + 0.20)) * 0.13 + smoothstep(0.07, 0.0, abs(d - 0.07)) * 0.065) * smoothstep(0.12, 0.94, vUv.y);
    gl_FragColor = vec4(0.92, 0.98, 1.0, 0.048 + sheen);
    #include <colorspace_fragment>
  }
`

const SPARKLE_FRAGMENT = /* glsl */ `
  uniform float uOpacity;
  uniform vec3 uColorCore;
  uniform vec3 uColorGold;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float dStar = pow(abs(p.x), 0.58) + pow(abs(p.y), 0.58);
    float mask = clamp(smoothstep(0.96, 0.68, dStar) + smoothstep(0.95, 0.10, length(p)) * 0.35, 0.0, 1.0);
    if (mask < 0.02) discard;
    vec3 col = mix(uColorGold, uColorCore, smoothstep(0.42, 0.0, length(p)) * 0.65);
    gl_FragColor = vec4(col, mask * uOpacity);
    #include <colorspace_fragment>
  }
`

function headUniforms() {
  return {
    uColorTop: { value: new THREE.Color(0xe5ff66) },
    uColorBase: { value: new THREE.Color(0xcfff04) },
    uColorShadow: { value: new THREE.Color(0x789900) },
    uColorDeep: { value: new THREE.Color(0x3e5000) },
    uBounceColor: { value: new THREE.Color(0xa8cc00) },
    uRimColor: { value: new THREE.Color(0xedffa0) },
    uBlushColor: { value: new THREE.Color(0xddfa46) },
    uEyeColor: { value: new THREE.Color(0x111318) },
    uLightDir: { value: new THREE.Vector3(-0.3, 0.68, 0.67).normalize() },
    uSquash: { value: 0 },
    uJiggle: { value: 0 },
    uBreathe: { value: 0 },
    uPokeDir: { value: new THREE.Vector2(0, 0) },
    uPokeAmt: { value: 0 },
    uSquashAnchorY: { value: SQUASH_ANCHOR_Y },
    uHeadRy: { value: HEAD_RY },
    uEyeMode: { value: 0 as number },
    uBlink: { value: 0 },
    uEyeScale: { value: 1 },
    uEyeOffset: { value: new THREE.Vector2(0, 0) },
    uSpiralAngle: { value: 0 },
    uHappyGlow: { value: 0 },
    uGlassesOffset: { value: new THREE.Vector2(0, 0) },
    uGlassesTilt: { value: 0 },
    uGlassesLift: { value: 0 },
  }
}

/** Same deformation as the head's vertex shader, so the glasses ride along. */
function deformCPU(pos: THREE.Vector3, squash: number, jiggle: number, breathe: number, pokeDir: THREE.Vector2, pokeAmt: number) {
  const out = pos.clone()
  const yNorm = clamp(out.y / HEAD_RY, -1, 1)
  const breathCheek = 1 + breathe * (0.72 + 0.38 * smoothstep(0.65, -0.75, yNorm))
  out.x *= breathCheek
  out.z *= breathCheek
  out.y = SQUASH_ANCHOR_Y + (out.y - SQUASH_ANCHOR_Y) * (1 + breathe * 0.55)
  const sy = Math.max(0.72, 1 + squash)
  const lowWeight = smoothstep(0.7, -0.75, yNorm)
  const mochiBulge = 1 + (1 / Math.sqrt(sy) - 1) * (0.86 + 0.24 * lowWeight)
  const jiggleWave = 1 + jiggle * Math.sin(yNorm * 2.2 + 0.6) * 0.036
  out.y = SQUASH_ANCHOR_Y + (out.y - SQUASH_ANCHOR_Y) * sy
  out.x *= mochiBulge * jiggleWave
  out.z *= mochiBulge * (1 - (jiggleWave - 1) * 0.32)
  const topFactor = smoothstep(yNorm, -0.85, 0.95)
  out.x -= pokeDir.x * pokeAmt * 0.11 * topFactor
  out.y -= Math.max(0, pokeDir.y) * pokeAmt * 0.055 * topFactor
  out.z -= pokeAmt * 0.065 * Math.exp(-Math.pow((yNorm - pokeDir.y * 0.45) / 0.72, 2))
  return out
}

// ── The mascot ──────────────────────────────────────────────────────────

export interface LimeOptions {
  /** Hover, poke and squish with the pointer */
  interactive?: boolean
  /** Poke or long-press released on the head */
  onActivate?: () => void
  /** Render one still frame and stop (no loop, no listeners) */
  still?: boolean
}

export class LimeMascot {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera: THREE.PerspectiveCamera
  private root = new THREE.Group()
  private body = new THREE.Group()
  private glasses = new THREE.Group()
  private sparkleGroup = new THREE.Group()
  private sparkles: THREE.Mesh[] = []
  private headMesh: THREE.Mesh
  private headMat: THREE.ShaderMaterial
  private frameMat: THREE.ShaderMaterial
  private lensMat: THREE.ShaderMaterial
  private sparkleMat: THREE.ShaderMaterial
  private head: ReturnType<typeof headUniforms>

  private state: State = 'idle'
  private stateTimer = 0
  private mood: MascotMood = 'idle'
  private raycaster = new THREE.Raycaster()
  private pointerNDC = new THREE.Vector2(9, 9)
  private mouseGlobal = new THREE.Vector2(0, 0)
  private smoothLook = new THREE.Vector2(0, 0)
  private isHovered = false
  private hoverHopCooldown = 0
  private restHoverSphere = new THREE.Sphere(new THREE.Vector3(0, 0.04, 0), 1.12)
  private isPointerDown = false
  private pressHoldTime = 0
  private pokeTimestamps: number[] = []

  private squash = 0
  private squashVel = 0
  private jiggle = 0
  private jiggleVel = 0
  private pokeDir = new THREE.Vector2(0, 0)
  private pokeAmt = 0
  private pokeAmtVel = 0
  private hopY = 0
  private hopVel = 0
  private glassesY = 0
  private glassesYVel = 0
  private glassesTilt = 0
  private glassesTiltVel = 0
  private glassesPopZ = 0
  private glassesPopZVel = 0
  private blinkTimer = 1.4 + Math.random() * 2
  private blinkPhase = 0
  private pendingDoubleBlink = false
  private spiralAngle = 0
  private happyGlow = 0
  private dizzyAlpha = 0

  private lastFrame = performance.now()
  private elapsed = Math.random() * 10
  private frame = 0
  private disposed = false
  private cleanups: (() => void)[] = []

  constructor(
    private container: HTMLElement,
    private options: LimeOptions = {},
  ) {
    const w = container.clientWidth || 160
    const h = container.clientHeight || 160
    this.camera = new THREE.PerspectiveCamera(26, w / h, 0.1, 30)
    this.camera.position.set(0, 0.04, 5.8)
    this.camera.lookAt(0, 0, 0)

    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!options.still })
    this.renderer.setSize(w, h, false)
    this.renderer.setPixelRatio(Math.min(Math.max(window.devicePixelRatio || 1, 2), 2.5))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.NoToneMapping
    const canvas = this.renderer.domElement
    canvas.style.width = '100%'
    canvas.style.height = '100%'
    canvas.style.display = 'block'
    container.appendChild(canvas)

    this.head = headUniforms()
    this.headMat = new THREE.ShaderMaterial({ uniforms: this.head, vertexShader: HEAD_VERTEX, fragmentShader: HEAD_FRAGMENT })
    this.frameMat = new THREE.ShaderMaterial({
      uniforms: {
        uHighlight: { value: new THREE.Color(0xffffff) },
        uBaseWhite: { value: new THREE.Color(0xf6f9fc) },
        uShadowWhite: { value: new THREE.Color(0xcbd8e8) },
        uBounce: { value: new THREE.Color(0xcfff04) },
        uLightDir: { value: new THREE.Vector3(-0.26, 0.74, 0.62).normalize() },
      },
      vertexShader: FRAME_VERTEX,
      fragmentShader: FRAME_FRAGMENT,
    })
    this.lensMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uGlintShift: { value: 0 } },
      vertexShader: UV_VERTEX,
      fragmentShader: LENS_FRAGMENT,
    })
    this.sparkleMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uOpacity: { value: 0 }, uColorCore: { value: new THREE.Color(0xffffff) }, uColorGold: { value: new THREE.Color(0xffd84d) } },
      vertexShader: UV_VERTEX,
      fragmentShader: SPARKLE_FRAGMENT,
    })

    const geo = geometry()
    this.scene.add(this.root)
    this.root.add(this.body)
    this.headMesh = new THREE.Mesh(geo.head, this.headMat)
    this.body.add(this.headMesh, this.glasses, this.sparkleGroup)
    for (const g of geo.frame) this.glasses.add(new THREE.Mesh(g, this.frameMat))
    for (const g of geo.lenses) this.glasses.add(new THREE.Mesh(g, this.lensMat))
    for (let i = 0; i < 5; i++) {
      const mesh = new THREE.Mesh(geo.sparkle, this.sparkleMat)
      mesh.userData = { angleOffset: (i / 5) * Math.PI * 2, radius: 0.72 + (i % 2) * 0.14, yBase: 0.44 + (i % 3) * 0.08, scaleBase: 0.78 + (i % 3) * 0.26 }
      this.sparkleGroup.add(mesh)
      this.sparkles.push(mesh)
    }

    if (options.still) {
      this.tick(1 / 60)
      return
    }
    this.bind()
    const ro = new ResizeObserver(() => this.resize())
    ro.observe(container)
    this.cleanups.push(() => ro.disconnect())
    this.loop()
  }

  /** Base expression when nobody is touching it. */
  setMood(mood: MascotMood) {
    this.mood = mood
    if (this.state === 'idle') this.head.uEyeMode.value = this.restingEye()
  }

  /** Pose for a still frame (avatars). */
  render() {
    this.head.uEyeMode.value = this.restingEye()
    this.happyGlow = this.mood === 'happy' ? 1 : 0
    this.tick(1 / 60)
  }

  get canvas() {
    return this.renderer.domElement
  }

  poke(dirX = 0.15, dirY = 0.2) {
    this.triggerPoke(dirX, dirY, false)
  }

  dizzy() {
    this.triggerDizzy()
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    cancelAnimationFrame(this.frame)
    for (const c of this.cleanups) c()
    for (const m of [this.headMat, this.frameMat, this.lensMat, this.sparkleMat]) m.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
  }

  private restingEye(): number {
    return this.mood === 'happy' ? EYE.happy : this.mood === 'thinking' ? EYE.focused : EYE.pill
  }

  private isSpecial() {
    return this.state === 'dizzy' || this.state === 'recover'
  }

  private triggerPoke(dirX: number, dirY: number, activate = true) {
    if (this.isSpecial()) return
    const now = performance.now()
    this.pokeTimestamps = this.pokeTimestamps.filter((ts) => now - ts < 1500)
    this.pokeTimestamps.push(now)
    if (this.pokeTimestamps.length >= 3) {
      this.pokeTimestamps = []
      this.triggerDizzy()
      return
    }
    this.squashVel = -2.85
    this.jiggleVel = 5.8
    this.hopVel = 1.45
    this.pokeDir.set(clamp(dirX, -1, 1), clamp(dirY, -1, 1))
    this.pokeAmtVel = 7.2
    this.glassesYVel = 1.45
    this.glassesTiltVel = (dirX >= 0 ? -1 : 1) * 2.1
    this.glassesPopZVel = 0.75
    this.state = 'squish'
    this.stateTimer = 0.48
    this.head.uEyeMode.value = EYE.squish
    if (activate) this.options.onActivate?.()
  }

  private triggerDizzy() {
    if (this.isSpecial()) return
    this.isPointerDown = false
    this.pokeTimestamps = []
    this.state = 'dizzy'
    this.stateTimer = 2.1
    this.head.uEyeMode.value = EYE.dizzy
    this.squashVel = -2.6
    this.jiggleVel = 9
    this.hopVel = 1.5
    this.glassesYVel = 1.85
    this.glassesTiltVel = 3.1
    this.glassesPopZVel = 0.9
  }

  private resize() {
    const w = this.container.clientWidth
    const h = this.container.clientHeight
    if (!w || !h) return
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(w, h, false)
  }

  private updatePointer(e: PointerEvent) {
    const r = this.container.getBoundingClientRect()
    this.pointerNDC.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
  }

  private bind() {
    const listen = <K extends keyof WindowEventMap>(target: Window | HTMLElement, type: K, fn: (e: WindowEventMap[K]) => void) => {
      target.addEventListener(type, fn as EventListener)
      this.cleanups.push(() => target.removeEventListener(type, fn as EventListener))
    }

    listen(window, 'pointermove', (e) => {
      this.mouseGlobal.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1)
      if (this.options.interactive) this.updatePointer(e)
    })
    if (!this.options.interactive) return

    listen(this.container, 'pointerdown', (e) => {
      if (this.isSpecial()) return
      this.updatePointer(e)
      this.raycaster.setFromCamera(this.pointerNDC, this.camera)
      const hits = this.raycaster.intersectObject(this.headMesh)
      if (!hits.length) return
      const local = this.headMesh.worldToLocal(hits[0].point.clone())
      this.pokeDir.set(clamp(local.x / HEAD_RX, -1, 1), clamp(local.y / HEAD_RY, -1, 1))
      this.isPointerDown = true
      this.pressHoldTime = 0
      this.state = 'press'
      this.head.uEyeMode.value = EYE.squish
      this.squashVel = Math.min(this.squashVel, -2.4)
      this.glassesYVel = -0.6
      this.glassesTiltVel = -this.pokeDir.x * 1.4
    })

    const release = () => {
      if (!this.isPointerDown) return
      this.isPointerDown = false
      if (this.isSpecial() || this.state !== 'press') return
      if (this.pressHoldTime > 0.22) {
        this.squashVel = 4.4
        this.jiggleVel = 9.5
        this.hopVel = 2.3
        this.glassesYVel = 2
        this.glassesTiltVel = (Math.random() > 0.5 ? 1 : -1) * 1.8
        this.glassesPopZVel = 0.8
        this.state = 'squish'
        this.stateTimer = 0.34
        this.options.onActivate?.()
      } else {
        this.triggerPoke(this.pokeDir.x, this.pokeDir.y)
      }
    }
    listen(window, 'pointerup', release)
    listen(window, 'pointercancel', release)
    listen(this.container, 'pointerleave', () => this.pointerNDC.set(9, 9))
  }

  private loop = () => {
    if (this.disposed) return
    this.frame = requestAnimationFrame(this.loop)
    const now = performance.now()
    const dt = Math.min((now - this.lastFrame) / 1000, 0.05)
    this.lastFrame = now
    this.tick(dt)
  }

  private tick(dt: number) {
    this.elapsed += dt
    const t = this.elapsed
    const h = this.head
    const thinking = this.mood === 'thinking'

    // 1. Hover, with hysteresis on the resting sphere so it never hops away from the cursor
    if (this.options.interactive) {
      this.hoverHopCooldown = Math.max(0, this.hoverHopCooldown - dt)
      this.raycaster.setFromCamera(this.pointerNDC, this.camera)
      const hit = this.raycaster.intersectObject(this.headMesh).length > 0
      const hovered = hit || (this.isHovered && this.raycaster.ray.intersectsSphere(this.restHoverSphere))
      this.container.style.cursor = this.isPointerDown ? 'grabbing' : hovered && !this.isSpecial() ? 'pointer' : 'default'
      if (hovered && !this.isHovered && this.state === 'idle') {
        this.state = 'hover'
        h.uEyeMode.value = EYE.happy
        if (this.hoverHopCooldown <= 0 && this.hopY < 0.09) {
          this.hoverHopCooldown = 0.65
          const headroom = Math.max(0, 1 - Math.max(0, this.hopY) / 0.22)
          this.hopVel = Math.max(this.hopVel, 1.85 * headroom)
          this.squashVel = Math.max(this.squashVel, 1.75)
          this.glassesYVel = 1.05
        }
      } else if (!hovered && this.isHovered && this.state === 'hover') {
        this.state = 'idle'
        h.uEyeMode.value = this.restingEye()
      }
      this.isHovered = hovered
    }

    // 2. State machine
    let targetSquash = thinking ? Math.sin(t * 6) * 0.012 : 0
    let targetPokeAmt = 0
    let targetEyeScale = 1
    const targetHappyGlow = this.state === 'hover' || this.mood === 'happy' ? 1 : 0
    const settle = () => {
      this.state = this.isHovered ? 'hover' : 'idle'
      h.uEyeMode.value = this.isHovered ? EYE.happy : this.restingEye()
    }
    if (this.state === 'press') {
      this.pressHoldTime += dt
      targetSquash = -0.17 - Math.min(1, this.pressHoldTime / 0.26) * 0.04
      targetPokeAmt = 0.72
      targetEyeScale = 0.94
    } else if (this.state === 'hover') {
      targetSquash = 0.022 + Math.sin(t * 5.2) * 0.01
      targetEyeScale = 1.05
    } else if (this.state === 'squish') {
      this.stateTimer -= dt
      if (this.stateTimer <= 0) settle()
    } else if (this.state === 'dizzy') {
      this.stateTimer -= dt
      this.spiralAngle += 10.5 * dt
      h.uSpiralAngle.value = this.spiralAngle
      if (this.stateTimer <= 0) {
        this.state = 'recover'
        this.stateTimer = 0.36
        this.squashVel = 2.4
        h.uEyeMode.value = this.restingEye()
      }
    } else if (this.state === 'recover') {
      this.stateTimer -= dt
      if (this.stateTimer <= 0) settle()
    }

    // 3. Springs: mochi squash and jiggle
    const stiff = this.state === 'press' ? 160 : 210
    const damp = this.state === 'press' ? 16 : 11.5
    this.squashVel += (targetSquash - this.squash) * stiff * dt
    this.squashVel *= Math.exp(-damp * dt)
    this.squash = clamp(this.squash + this.squashVel * dt, -0.25, 0.2)
    this.jiggleVel += -240 * this.jiggle * dt
    this.jiggleVel *= Math.exp(-7.8 * dt)
    this.jiggle += this.jiggleVel * dt
    this.pokeAmtVel += (targetPokeAmt - this.pokeAmt) * 145 * dt
    this.pokeAmtVel *= Math.exp(-11.5 * dt)
    this.pokeAmt = clamp(this.pokeAmt + this.pokeAmtVel * dt, 0, 1.35)
    const breathe = Math.sin(t * 2.35) * 0.018

    // 4. Float and hop, with a ceiling so it never flies off
    this.hopVel += -28 * this.hopY * dt
    this.hopVel *= Math.exp(-7.8 * dt)
    this.hopY += this.hopVel * dt
    if (this.hopY > 0.24) {
      this.hopY = 0.24
      if (this.hopVel > 0) this.hopVel = 0
    } else if (this.hopY < -0.14) {
      this.hopY = -0.14
      if (this.hopVel < 0) this.hopVel = 0
    }
    const bob = Math.sin(t * (thinking ? 4.3 : 2.15)) * 0.048
    this.root.position.y = bob + this.hopY + (this.state === 'press' ? -0.05 : 0)

    // 5. Look toward the cursor, plus special poses
    this.smoothLook.lerp(this.mouseGlobal, 1 - Math.exp(-8.5 * dt))
    const look = thinking ? new THREE.Vector2(0.45, 0.5) : this.smoothLook
    this.root.position.x = lerp(this.root.position.x, clamp(look.x * 0.06, -0.07, 0.07), 1 - Math.exp(-6 * dt))
    const dizzyW = this.state === 'dizzy' ? Math.min(1, this.stateTimer * 0.85) : 0
    const recoverShake = this.state === 'recover' ? Math.sin(this.stateTimer * 52) * 0.22 * (this.stateTimer / 0.36) : 0
    const rotY = clamp(look.x * 0.35, -0.38, 0.38) + Math.sin(t * 14) * 0.24 * dizzyW + recoverShake
    const rotX = clamp(-look.y * 0.22, -0.24, 0.24) + Math.cos(t * 10.5) * 0.12 * dizzyW + (this.state === 'press' ? 0.08 : 0)
    const rotZ =
      Math.sin(t * 1.45) * 0.025 +
      (this.state === 'press' ? -this.pokeDir.x * 0.11 : 0) +
      (this.state === 'hover' ? Math.sin(t * 4.4) * 0.045 : 0) +
      Math.sin(t * 7.2) * 0.16 * dizzyW +
      recoverShake * 0.45
    const smooth = 1 - Math.exp(-10.5 * dt)
    this.body.rotation.set(lerp(this.body.rotation.x, rotX, smooth), lerp(this.body.rotation.y, rotY, smooth), lerp(this.body.rotation.z, rotZ, smooth))

    // 6. Head uniforms
    h.uSquash.value = this.squash
    h.uJiggle.value = this.jiggle
    h.uBreathe.value = breathe
    h.uPokeDir.value.copy(this.pokeDir)
    h.uPokeAmt.value = this.pokeAmt
    this.happyGlow = lerp(this.happyGlow, targetHappyGlow, 1 - Math.exp(-8 * dt))
    h.uHappyGlow.value = this.happyGlow
    h.uEyeScale.value = lerp(h.uEyeScale.value, targetEyeScale, 1 - Math.exp(-12 * dt))

    // 7. Eyes follow the cursor and blink, sometimes twice
    const eyeX = clamp(look.x * 0.072, -0.082, 0.082)
    const eyeY = clamp(look.y * 0.056, -0.065, 0.065)
    h.uEyeOffset.value.set(eyeX, eyeY)
    this.blinkTimer -= dt
    if (this.blinkTimer <= 0 && this.state === 'idle') {
      this.blinkPhase = 1
      if (!this.pendingDoubleBlink && Math.random() < 0.24) {
        this.pendingDoubleBlink = true
        this.blinkTimer = 0.2
      } else {
        this.pendingDoubleBlink = false
        this.blinkTimer = 2.6 + Math.random() * 3
      }
    }
    let blink = 0
    if (this.blinkPhase > 0) {
      this.blinkPhase = Math.max(0, this.blinkPhase - dt * 8.2)
      blink = Math.sin(this.blinkPhase * Math.PI)
    }
    h.uBlink.value = blink

    // 8. Glasses micro-springs
    const gTiltTarget = this.state === 'dizzy' ? Math.sin(t * 9.5) * 0.11 * dizzyW : 0
    const gYTarget = this.state === 'dizzy' ? (0.045 + Math.abs(Math.sin(t * 7)) * 0.035) * dizzyW : 0
    this.glassesYVel += (gYTarget - this.glassesY) * 185 * dt
    this.glassesYVel *= Math.exp(-9.5 * dt)
    this.glassesY += this.glassesYVel * dt
    this.glassesTiltVel += (gTiltTarget - this.glassesTilt) * 160 * dt
    this.glassesTiltVel *= Math.exp(-8.5 * dt)
    this.glassesTilt += this.glassesTiltVel * dt
    this.glassesPopZVel += -170 * this.glassesPopZ * dt
    this.glassesPopZVel *= Math.exp(-10.5 * dt)
    this.glassesPopZ += this.glassesPopZVel * dt

    const face = deformCPU(new THREE.Vector3(0, FACE_OFFSET_Y, HEAD_RZ), this.squash, this.jiggle, breathe, this.pokeDir, this.pokeAmt)
    const sy = Math.max(0.72, 1 + this.squash)
    const gScaleX = 1 / Math.sqrt(sy)
    const px = eyeX * 0.3
    const py = eyeY * 0.26
    this.glasses.position.set(face.x + px, face.y + py + this.glassesY, face.z - HEAD_RZ + this.glassesPopZ)
    this.glasses.rotation.z = this.glassesTilt
    this.glasses.scale.set(lerp(1, gScaleX, 0.78), lerp(1, sy, 0.56), lerp(1, gScaleX, 0.52))
    h.uGlassesOffset.value.set(px, py + this.glassesY)
    h.uGlassesTilt.value = this.glassesTilt
    h.uGlassesLift.value = Math.max(0, this.glassesY + this.glassesPopZ * 0.5)
    this.lensMat.uniforms.uGlintShift.value = -this.body.rotation.y * 0.55

    // 9. Sparkles orbit while dizzy
    this.dizzyAlpha = lerp(this.dizzyAlpha, this.state === 'dizzy' ? 1 : 0, 1 - Math.exp(-9 * dt))
    this.sparkleMat.uniforms.uOpacity.value = this.dizzyAlpha
    this.sparkleGroup.visible = this.dizzyAlpha > 0.01
    if (this.sparkleGroup.visible) {
      this.sparkles.forEach((sp, i) => {
        const d = sp.userData as { angleOffset: number; radius: number; yBase: number; scaleBase: number }
        const ang = t * 3.8 + d.angleOffset
        sp.position.set(Math.cos(ang) * d.radius, d.yBase + face.y + Math.sin(t * 6.5 + i * 1.3) * 0.07, 0.72 + Math.sin(ang) * 0.26)
        sp.scale.setScalar(d.scaleBase * (0.78 + 0.32 * Math.sin(t * 9 + i * 2.1)) * (0.6 + 0.4 * this.dizzyAlpha))
        sp.rotation.z = Math.sin(t * 4.5 + i) * 0.35
      })
    }

    this.renderer.render(this.scene, this.camera)
  }
}

/** Still portraits for small avatars, rendered once per mood and reused. */
const portraits = new Map<MascotMood, string>()

export function mascotPortrait(mood: MascotMood): string | null {
  const cached = portraits.get(mood)
  if (cached) return cached
  try {
    const host = document.createElement('div')
    host.style.cssText = 'position:fixed;left:-9999px;top:0;width:96px;height:96px'
    document.body.appendChild(host)
    const m = new LimeMascot(host, { still: true })
    m.setMood(mood)
    m.render()
    const url = m.canvas.toDataURL('image/png')
    m.dispose()
    host.remove()
    portraits.set(mood, url)
    return url
  } catch {
    return null
  }
}
