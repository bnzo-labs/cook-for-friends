/** Dessert, ingredient and workbench meshes for the Taste → Learn chapters. */
import * as THREE from "three"

import { FOOD, mat } from "./parts"

const shadowed = <T extends THREE.Object3D>(o: T): T => {
  o.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = true
      c.receiveShadow = true
    }
  })
  return o
}

const sphere = (r: number, color: number, rough = 0.7) =>
  new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), mat(color, rough))

export function tartlet(): THREE.Group {
  const g = new THREE.Group()
  const crust = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.52, 0.2, 48), mat(FOOD.crust, 0.85))
  crust.position.y = 0.1
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.055, 12, 48), mat(FOOD.crust, 0.85))
  rim.rotation.x = Math.PI / 2
  rim.position.y = 0.2
  const cream = new THREE.Mesh(new THREE.CylinderGeometry(0.53, 0.53, 0.05, 48), mat(FOOD.cream, 0.5))
  cream.position.y = 0.21
  g.add(crust, rim, cream)
  const rings: [number, number][] = [[0, 1], [0.24, 6], [0.43, 11]]
  rings.forEach(([r, n]) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      const b = sphere(0.085, FOOD.raspberry, 0.55)
      b.scale.set(1, 1.15, 1)
      b.position.set(Math.sin(a) * r, 0.3, Math.cos(a) * r)
      g.add(b)
    }
  })
  return shadowed(g)
}

export function chou(): THREE.Group {
  const g = new THREE.Group()
  const body = sphere(0.48, FOOD.choux, 0.85)
  body.scale.set(1, 0.68, 1)
  body.position.y = 0.32
  const cap = sphere(0.42, FOOD.craquelin, 0.95)
  cap.scale.set(1, 0.32, 1)
  cap.position.y = 0.55
  const cream = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.075, 14, 48), mat(FOOD.cream, 0.5))
  cream.rotation.x = Math.PI / 2
  cream.position.y = 0.36
  const sugar = sphere(0.06, FOOD.flour, 0.4)
  sugar.position.y = 0.66
  g.add(body, cap, cream, sugar)
  return shadowed(g)
}

function macaron(shell: number, filling: number): THREE.Group {
  const g = new THREE.Group()
  const top = sphere(0.36, shell, 0.8)
  top.scale.set(1, 0.32, 1)
  top.position.y = 0.2
  const bottom = top.clone()
  bottom.position.y = 0.06
  const fill = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.07, 40), mat(filling, 0.5))
  fill.position.y = 0.13
  g.add(top, bottom, fill)
  return g
}

export function macarons(): THREE.Group {
  const g = new THREE.Group()
  const a = macaron(FOOD.macPista, FOOD.cream)
  const b = macaron(FOOD.macRasp, FOOD.jam)
  b.position.set(0.05, 0.27, -0.02)
  b.rotation.z = 0.08
  const c = macaron(FOOD.macChoc, FOOD.macChoc)
  c.position.set(-0.02, 0.54, 0.03)
  c.rotation.z = -0.06
  g.add(a, b, c)
  return shadowed(g)
}

export function cookie(): THREE.Group {
  const g = new THREE.Group()
  const make = () => {
    const c = new THREE.Group()
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.52, 0.12, 40), mat(FOOD.cookie, 0.95))
    disc.position.y = 0.06
    c.add(disc)
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4
      const r = 0.12 + ((i * 37) % 30) / 100
      const chip = sphere(0.05, FOOD.chip, 0.6)
      chip.position.set(Math.sin(a) * r, 0.13, Math.cos(a) * r)
      c.add(chip)
    }
    return c
  }
  const back = make()
  back.position.set(0, 0.42, -0.35)
  back.rotation.x = -1.1
  g.add(make(), back)
  return shadowed(g)
}

export function bench(): THREE.Group {
  const g = new THREE.Group()
  const top = new THREE.Mesh(new THREE.BoxGeometry(7, 0.22, 3.6), mat(FOOD.wood, 0.9))
  top.position.y = -0.11
  g.add(top)
  return shadowed(g)
}

/** Flour bag, eggs, butter, sugar bowl. Children are dropped in one by one. */
export function ingredients(): THREE.Group {
  const g = new THREE.Group()
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.72, 0.34), mat(FOOD.flour, 0.95))
  bag.position.set(-1.1, 0.36, -0.2)
  bag.rotation.y = 0.3
  const eggs = new THREE.Group()
  ;([[-0.35, 0.25], [-0.12, 0.4], [-0.25, 0.55]] as const).forEach(([x, z]) => {
    const e = sphere(0.13, FOOD.egg, 0.6)
    e.scale.set(1, 1.25, 1)
    e.position.set(x, 0.16, z)
    eggs.add(e)
  })
  const butter = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.17, 0.26), mat(FOOD.butter, 0.5))
  butter.position.set(0.45, 0.085, 0.35)
  butter.rotation.y = -0.25
  const bowl = new THREE.Group()
  const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.22, 0.26, 40, 1, true), mat(FOOD.plate, 0.35))
  shell.position.y = 0.13
  const sugar = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.02, 40), mat(FOOD.flour, 0.9))
  sugar.position.y = 0.21
  bowl.add(shell, sugar)
  bowl.position.set(1.1, 0, -0.25)
  g.add(bag, eggs, butter, bowl)
  return shadowed(g)
}

export function pipingBag(): THREE.Group {
  const g = new THREE.Group()
  const bag = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.25, 40, 1, true), mat(FOOD.flour, 0.5))
  bag.rotation.x = Math.PI
  const fill = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.75, 40), mat(FOOD.frosting, 0.5))
  fill.rotation.x = Math.PI
  fill.position.y = -0.2
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 8), mat(FOOD.steel, 0.3, 0.2))
  tip.rotation.x = Math.PI
  tip.position.y = -0.68
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.04, 10, 40), mat(FOOD.petalA, 0.6))
  cuff.rotation.x = Math.PI / 2
  cuff.position.y = 0.5
  g.add(bag, fill, tip, cuff)
  return shadowed(g)
}

/** Crumb / flour burst. Call `update(amount)` with 0..1 (0 = hidden). */
export function burst(color: number, count: number, size: number) {
  const dirs = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    const u = Math.random() * Math.PI * 2
    const v = Math.random() * 0.9 + 0.1
    const s = 0.6 + Math.random() * 0.8
    dirs.set([Math.cos(u) * s, v * s * 1.2, Math.sin(u) * s], i * 3)
  }
  const geo = new THREE.BufferGeometry()
  const pos = new Float32Array(count * 3)
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3))
  const material = new THREE.PointsMaterial({ color, size, transparent: true, depthWrite: false })
  const points = new THREE.Points(geo, material)
  points.frustumCulled = false
  const update = (amount: number) => {
    const a = Math.max(0, Math.min(1, amount))
    points.visible = a > 0.001 && a < 0.999
    const spread = Math.sin(a * Math.PI) * 1.1
    const drop = a * a * 0.6
    for (let i = 0; i < count; i++) {
      pos[i * 3] = dirs[i * 3]! * spread
      pos[i * 3 + 1] = 0.4 + dirs[i * 3 + 1]! * spread - drop
      pos[i * 3 + 2] = dirs[i * 3 + 2]! * spread
    }
    geo.attributes.position!.needsUpdate = true
    material.opacity = Math.sin(a * Math.PI)
  }
  update(0)
  return { points, update }
}
