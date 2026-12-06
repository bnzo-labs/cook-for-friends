/**
 * Procedural meshes for the experience scene. Placeholder art until real
 * footage exists: shapes stay simple, colours are food colours (not brand).
 */
import * as THREE from "three"

export const FOOD = {
  sponge: 0xe9c48a,
  spongeDark: 0xd6a463,
  jam: 0xb5294e,
  cream: 0xfff6e8,
  frosting: 0xf6dfe6,
  petalA: 0xc9417a,
  petalB: 0xf2b84b,
  leaf: 0x7da35f,
  crust: 0xd49a54,
  raspberry: 0xc0284f,
  choux: 0xe0a85c,
  craquelin: 0x9c5a2c,
  macPista: 0xb9d39a,
  macRasp: 0xf0a3bb,
  macChoc: 0x6b3d2a,
  cookie: 0xc98a4b,
  chip: 0x3d2219,
  plate: 0xfbfbfa,
  wood: 0xc9a074,
  flour: 0xffffff,
  egg: 0xf3e2c6,
  butter: 0xf7e09a,
  steel: 0xc7ccd1,
  ink: 0x2a2026,
} as const

const matCache = new Map<number, THREE.MeshStandardMaterial>()
export function mat(color: number, roughness = 0.75, metalness = 0): THREE.MeshStandardMaterial {
  const key = color * 100 + Math.round(roughness * 10) * 10 + Math.round(metalness * 10)
  let m = matCache.get(key)
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness, metalness, side: THREE.DoubleSide })
    matCache.set(key, m)
  }
  return m
}

export function disposeMaterials(): void {
  matCache.forEach((m) => m.dispose())
  matCache.clear()
}

const shadowed = <T extends THREE.Object3D>(o: T): T => {
  o.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = true
      c.receiveShadow = true
    }
  })
  return o
}

/** Rectangle in the plane that contains the Y axis and the radial direction at `theta`. */
function radialFace(theta: number, r0: number, r1: number, y0: number, y1: number, m: THREE.Material) {
  const face = new THREE.Mesh(new THREE.PlaneGeometry(r1 - r0, y1 - y0), m)
  const mid = (r0 + r1) / 2
  face.position.set(Math.sin(theta) * mid, (y0 + y1) / 2, Math.cos(theta) * mid)
  face.rotation.y = theta - Math.PI / 2
  return face
}

/** A solid cylinder sector with its two cut faces closed. */
function sector(r: number, y0: number, y1: number, t0: number, len: number, m: THREE.Material) {
  const g = new THREE.Group()
  const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, y1 - y0, 72, 1, false, t0, len), m)
  body.position.y = (y0 + y1) / 2
  g.add(body, radialFace(t0, 0, r, y0, y1, m), radialFace(t0 + len, 0, r, y0, y1, m))
  return g
}

export const WEDGE = Math.PI / 5

export type CakePart = {
  root: THREE.Group
  layers: THREE.Group[]
  frostWall: THREE.Group
  frostTop: THREE.Group
  piping: THREE.InstancedMesh[]
  flowers: THREE.Group[]
}

const LAYERS: { y0: number; y1: number; color: number; filling: number | null }[] = [
  { y0: 0, y1: 0.3, color: FOOD.sponge, filling: FOOD.cream },
  { y0: 0.35, y1: 0.65, color: FOOD.spongeDark, filling: FOOD.jam },
  { y0: 0.7, y1: 1.0, color: FOOD.sponge, filling: null },
]

function beads(t0: number, len: number, ring: { r: number; y: number; size: number }, perRev: number) {
  const n = Math.max(1, Math.round((perRev * len) / (Math.PI * 2)))
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(ring.size, 12, 10), mat(FOOD.cream, 0.55), n)
  const m4 = new THREE.Matrix4()
  for (let i = 0; i < n; i++) {
    const a = t0 + ((i + 0.5) / n) * len
    m4.makeScale(1, 0.8, 1).setPosition(Math.sin(a) * ring.r, ring.y, Math.cos(a) * ring.r)
    mesh.setMatrixAt(i, m4)
  }
  mesh.userData.max = n
  mesh.count = 0
  return mesh
}

export function flower(petal: number): THREE.Group {
  const g = new THREE.Group()
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), mat(petal, 0.6))
    p.scale.set(1, 0.6, 1.4)
    p.position.set(Math.sin(a) * 0.08, 0, Math.cos(a) * 0.08)
    p.rotation.y = a
    g.add(p)
  }
  const heart = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), mat(FOOD.petalB, 0.5))
  heart.position.y = 0.03
  const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), mat(FOOD.leaf, 0.7))
  leaf.scale.set(0.6, 0.25, 1.6)
  leaf.position.set(0.12, -0.02, 0.1)
  g.add(heart, leaf)
  return g
}

/** Cake (or its slice) between angles t0 and t0 + len. */
export function cakePart(t0: number, len: number, flowerAngles: number[]): CakePart {
  const root = new THREE.Group()
  const layers = LAYERS.map((l) => {
    const g = new THREE.Group()
    g.add(sector(1, l.y0, l.y1, t0, len, mat(l.color, 0.9)))
    if (l.filling !== null) g.add(sector(0.985, l.y1, l.y1 + 0.05, t0, len, mat(l.filling, 0.6)))
    return g
  })
  const frost = mat(FOOD.frosting, 0.55)
  const frostWall = new THREE.Group()
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 1.0, 72, 1, true, t0, len), frost)
  wall.position.y = 0.5
  frostWall.add(wall, radialFace(t0, 1.0, 1.05, 0, 1.0, frost), radialFace(t0 + len, 1.0, 1.05, 0, 1.0, frost))
  const frostTop = sector(1.05, 1.0, 1.07, t0, len, frost)
  const piping = [
    beads(t0, len, { r: 1.07, y: 0.05, size: 0.07 }, 64),
    beads(t0, len, { r: 0.97, y: 1.09, size: 0.055 }, 64),
  ]
  const flowers = flowerAngles.map((a, i) => {
    const f = flower(i % 2 === 0 ? FOOD.petalA : FOOD.petalB)
    f.position.set(Math.sin(a) * 0.68, 1.12, Math.cos(a) * 0.68)
    return f
  })
  root.add(...layers, frostWall, frostTop, ...piping, ...flowers)
  return { root: shadowed(root), layers, frostWall, frostTop, piping, flowers }
}

export function turntable(): THREE.Group {
  const g = new THREE.Group()
  const top = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 0.06, 72), mat(FOOD.plate, 0.35))
  top.position.y = -0.03
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.55, 32), mat(FOOD.plate, 0.35))
  neck.position.y = -0.33
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.8, 0.06, 64), mat(FOOD.plate, 0.35))
  foot.position.y = -0.63
  g.add(top, neck, foot)
  return shadowed(g)
}

export function plate(): THREE.Group {
  const g = new THREE.Group()
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 0.85, 0.05, 64), mat(FOOD.plate, 0.3))
  base.position.y = -0.025
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.035, 12, 64), mat(FOOD.plate, 0.3))
  rim.rotation.x = Math.PI / 2
  g.add(base, rim)
  return shadowed(g)
}

export function knife(): THREE.Group {
  const g = new THREE.Group()
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.42, 1.7), mat(FOOD.steel, 0.3, 0.2))
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.6), mat(FOOD.ink, 0.6))
  handle.position.set(0, 0.12, -1.1)
  g.add(blade, handle)
  return shadowed(g)
}
