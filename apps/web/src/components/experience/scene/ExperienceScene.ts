/**
 * The single WebGL scene behind the storefront experience.
 * Driven only by `setState(section, t)`; it never reads scroll itself.
 */
import * as THREE from "three"

import { createPhases, dessertBlend, easeInOut, easeOutBack, windowed, type SectionId } from "../lib/beats"
import { bench, burst, chou, cookie, ingredients, macarons, pipingBag, tartlet } from "./desserts"
import { cakePart, disposeMaterials, FOOD, knife, plate, turntable, WEDGE, type CakePart } from "./parts"

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const lerpV = (a: THREE.Vector3, b: THREE.Vector3, t: number) => a.clone().lerp(b, t)

/** Slice pose on the dessert plate: one cut face turned three-quarters to camera. */
const SLICE_ROT = -(Math.PI / 2 + WEDGE / 2) + 0.55
const SLICE_POS = V(-Math.sin(SLICE_ROT) * 0.62, 0, -Math.cos(SLICE_ROT) * 0.62)

export class ExperienceScene {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(35, 1, 0.1, 60)
  private world = new THREE.Group()
  private spin = new THREE.Group()
  private table = turntable()
  private main: CakePart
  private slice: CakePart
  private topper: THREE.Group
  private topperTex: THREE.CanvasTexture
  private knife = knife()
  private plate = plate()
  private desserts: THREE.Group[]
  private crumbs = burst(FOOD.sponge, 140, 0.05)
  private flour = burst(FOOD.flour, 220, 0.04)
  private bench = bench()
  private ingredients = ingredients()
  private bag = pipingBag()
  private camPos = V(0, 5.4, 3)
  private camTarget = V(0, 0.55, 0)
  private wantPos = V(0, 5.4, 3)
  private wantTarget = V(0, 0.55, 0)
  private anchorX = 0
  /** Pulls the camera back from its target; larger on narrow screens. */
  private zoom = 1.3
  private raf = 0
  private disposed = false

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap

    this.scene.add(new THREE.HemisphereLight(0xfff8f0, 0xe8d2da, 1.25))
    const key = new THREE.DirectionalLight(0xffffff, 1.9)
    key.position.set(3, 6, 4)
    key.castShadow = true
    key.shadow.mapSize.set(1024, 1024)
    key.shadow.camera.left = key.shadow.camera.bottom = -4
    key.shadow.camera.right = key.shadow.camera.top = 4
    key.shadow.bias = -0.0005
    key.shadow.normalBias = 0.03
    key.shadow.radius = 6
    const rim = new THREE.DirectionalLight(0xffe3ec, 0.6)
    rim.position.set(-4, 3, -3)
    this.scene.add(key, rim, this.world)

    this.main = cakePart(WEDGE / 2, Math.PI * 2 - WEDGE, [1.9, 3.0, 4.1, 5.2])
    this.slice = cakePart(-WEDGE / 2, WEDGE, [0])
    const { group, texture } = this.makeTopper()
    this.topper = group
    this.topperTex = texture
    this.main.root.add(this.topper)
    this.spin.add(this.main.root, this.slice.root)

    this.desserts = [this.slice.root, tartlet(), chou(), macarons(), cookie()]
    this.desserts.slice(1).forEach((d) => this.world.add(d))
    this.bench.position.y = -3
    this.world.add(this.table, this.spin, this.knife, this.plate, this.crumbs.points, this.flour.points)
    this.world.add(this.bench, this.ingredients, this.bag)

    this.resize()
    this.setState("create", 0)
    this.loop()
  }

  private makeTopper() {
    const c = document.createElement("canvas")
    c.width = 512
    c.height = 192
    const texture = new THREE.CanvasTexture(c)
    texture.colorSpace = THREE.SRGBColorSpace
    const group = new THREE.Group()
    const card = new THREE.Mesh(
      new THREE.PlaneGeometry(0.7, 0.26),
      new THREE.MeshStandardMaterial({ map: texture, transparent: true, roughness: 0.6, side: THREE.DoubleSide }),
    )
    card.position.y = 0.42
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.42), new THREE.MeshStandardMaterial({ color: FOOD.ink }))
    stick.position.y = 0.17
    group.add(card, stick)
    group.position.set(0, 1.07, -0.15)
    return { group, texture }
  }

  setTopperText(text: string): void {
    const c = this.topperTex.image as HTMLCanvasElement
    const ctx = c.getContext("2d")
    if (!ctx) return
    ctx.clearRect(0, 0, c.width, c.height)
    ctx.fillStyle = "#2a2026"
    ctx.beginPath()
    ctx.roundRect(8, 8, c.width - 16, c.height - 16, 80)
    ctx.fill()
    const font = getComputedStyle(document.documentElement).getPropertyValue("--font-display").trim() || "Georgia, serif"
    let size = 96
    ctx.fillStyle = "#fff6e8"
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    do {
      ctx.font = `600 ${size}px ${font}`
      size -= 4
    } while (ctx.measureText(text).width > c.width - 80 && size > 28)
    ctx.fillText(text, c.width / 2, c.height / 2 + 4)
    this.topperTex.needsUpdate = true
  }

  resize(): void {
    const w = this.canvas.clientWidth || window.innerWidth
    const h = this.canvas.clientHeight || window.innerHeight
    this.renderer.setSize(w, h, false)
    const aspect = w / h
    this.camera.aspect = aspect
    this.camera.fov = aspect < 0.8 ? 52 : 35
    this.camera.updateProjectionMatrix()
    this.anchorX = aspect > 1.1 ? 1.25 : 0
    this.zoom = aspect < 0.8 ? 1.55 : 1.3
    this.world.position.y = aspect < 0.8 ? 0.95 : 0
  }

  setState(section: SectionId, t: number): void {
    this.applyBuild(section === "create" ? t : 1)
    this.spin.rotation.y = section === "create" ? t * Math.PI * 2 : 0
    const show = (o: THREE.Object3D, s: number) => {
      o.visible = s > 0.001
      o.scale.setScalar(Math.max(s, 0.001))
    }
    // defaults, overridden per section below
    this.main.root.visible = true
    this.knife.visible = false
    this.crumbs.update(0)
    this.flour.update(0)
    this.desserts.slice(1).forEach((d) => show(d, 0))
    show(this.ingredients, 0)
    show(this.bag, 0)
    this.bench.position.y = -3
    this.bench.visible = section === "rewind" || section === "learn"
    this.resetSlice()
    this.table.position.x = 0
    this.table.visible = section === "create" || section === "cut"
    this.main.root.position.x = 0
    this.main.root.scale.setScalar(1)
    show(this.plate, 0)
    let anchor = this.anchorX

    if (section === "create") {
      const e = easeInOut(t)
      this.wantPos.copy(lerpV(V(0, 5.4, 3.0), V(0, 2.5, 4.6), e))
      this.wantTarget.set(0, 0.55, 0)
    } else if (section === "cut") {
      this.cut(t)
    } else if (section === "taste") {
      this.taste(t, show)
    } else if (section === "rewind") {
      anchor = lerp(this.anchorX, 0, easeInOut(windowed(t, 0, 0.5)))
      this.rewind(t, show)
    } else {
      anchor = 0
      this.learn(t, show)
    }
    this.world.position.x = anchor
  }

  private applyBuild(t: number): void {
    const ph = createPhases(t)
    for (const part of [this.main, this.slice]) {
      part.layers.forEach((l, i) => {
        const v = ph.layers[i] ?? 1
        l.visible = v > 0.001
        l.position.y = (1 - v) * 2.6
      })
      part.frostWall.visible = ph.frosting > 0.001
      part.frostWall.scale.y = Math.max(ph.frosting, 0.001)
      const top = windowed(ph.frosting, 0.85, 1)
      part.frostTop.visible = top > 0.001
      part.frostTop.scale.set(Math.max(top, 0.001), 1, Math.max(top, 0.001))
      part.piping.forEach((m) => (m.count = Math.floor(ph.piping * (m.userData.max as number))))
      part.flowers.forEach((f) => {
        f.visible = ph.flowers > 0.001
        f.scale.setScalar(Math.max(ph.flowers, 0.001))
      })
    }
    this.topper.visible = ph.topper > 0.001
    this.topper.scale.setScalar(Math.max(ph.topper, 0.001))
  }

  private resetSlice(): void {
    this.slice.root.position.set(0, 0, 0)
    this.slice.root.rotation.set(0, 0, 0)
    this.slice.root.scale.setScalar(1)
    this.slice.root.visible = true
  }

  private placeSlice(s: number): void {
    const bump = Math.sin(s * Math.PI) * 0.9
    this.slice.root.position.copy(lerpV(V(0, 0, 0), SLICE_POS, s)).add(V(0, bump * 0.3, bump))
    this.slice.root.rotation.y = lerp(0, SLICE_ROT, s)
  }

  private cut(t: number): void {
    const down = easeInOut(windowed(t, 0, 0.22))
    const up = easeInOut(windowed(t, 0.24, 0.42))
    this.knife.visible = t < 0.45
    this.knife.rotation.y = WEDGE / 2
    this.knife.position.set(Math.sin(WEDGE / 2) * 0.55, lerp(2.4, 0.6, down) + up * 1.8, Math.cos(WEDGE / 2) * 0.55)
    const m = easeInOut(windowed(t, 0.35, 0.85))
    this.main.root.position.x = -3.4 * m
    this.main.root.scale.setScalar(lerp(1, 0.75, m))
    this.table.position.x = -3.4 * m
    this.placeSlice(easeInOut(windowed(t, 0.3, 1)))
    const p = easeOutBack(windowed(t, 0.5, 0.9))
    this.plate.visible = p > 0.001
    this.plate.scale.setScalar(Math.max(p, 0.001))
    const e = easeInOut(t)
    this.wantPos.copy(lerpV(V(0, 2.5, 4.6), V(0, 1.5, 3.6), e))
    this.wantTarget.copy(lerpV(V(0, 0.55, 0), V(0, 0.42, 0), e))
  }

  private taste(t: number, show: (o: THREE.Object3D, s: number) => void): void {
    this.main.root.visible = false
    this.table.position.x = -6
    show(this.plate, 1)
    this.placeSlice(1)
    const b = dessertBlend(t, this.desserts.length)
    this.desserts.forEach((d, i) => {
      let s = 0
      if (i === b.from) s = 1 - easeInOut(windowed(b.mix, 0, 0.5))
      if (i === b.to && b.to !== b.from) s = Math.max(s, easeOutBack(windowed(b.mix, 0.5, 1)))
      if (i === 0) {
        this.slice.root.visible = s > 0.001
        this.slice.root.scale.setScalar(Math.max(s, 0.001))
      } else {
        show(d, s)
        d.rotation.y = t * Math.PI * 1.5
      }
    })
    this.crumbs.update(b.from === b.to ? 0 : b.mix)
    this.wantPos.set(Math.sin(t * Math.PI * 2) * 0.35, 1.5, 3.6)
    this.wantTarget.set(0, 0.4, 0)
  }

  private rewind(t: number, show: (o: THREE.Object3D, s: number) => void): void {
    this.main.root.visible = false
    this.slice.root.visible = false
    this.table.position.x = -6
    const last = this.desserts[this.desserts.length - 1]!
    show(last, 1 - easeInOut(windowed(t, 0, 0.25)))
    show(this.plate, 1 - easeInOut(windowed(t, 0.05, 0.3)))
    this.crumbs.update(windowed(t, 0, 0.35))
    this.bench.position.y = lerp(-3, 0, easeInOut(windowed(t, 0.1, 0.45)))
    show(this.ingredients, 1)
    this.ingredients.children.forEach((c, i) => {
      const v = easeOutBack(windowed(t, 0.3 + i * 0.09, 0.55 + i * 0.09))
      c.visible = v > 0.001
      c.userData.baseY ??= c.position.y
      c.position.y = (c.userData.baseY as number) + (1 - v) * 3
    })
    this.flour.update(windowed(t, 0.6, 1))
    const e = easeInOut(t)
    this.wantPos.copy(lerpV(V(0, 1.5, 3.6), V(0, 2.6, 4.4), e))
    this.wantTarget.set(0, 0.3, 0)
  }

  private learn(t: number, show: (o: THREE.Object3D, s: number) => void): void {
    this.main.root.visible = false
    this.slice.root.visible = false
    this.bench.position.y = 0
    show(this.ingredients, 1)
    this.ingredients.children.forEach((c) => {
      c.visible = true
      if (c.userData.baseY !== undefined) c.position.y = c.userData.baseY as number
    })
    const p = easeInOut(windowed(t, 0, 0.45))
    show(this.bag, 1)
    this.bag.position.copy(lerpV(V(0, 3.6, -2.2), V(0, 1.55, 1.6), p))
    this.bag.rotation.set(lerp(0, -1.15, p), 0, lerp(0.4, 0, p))
    const c = easeInOut(windowed(t, 0.45, 1))
    this.bag.position.x = lerp(0, 1.2, c)
    this.wantPos.copy(lerpV(V(0, 2.6, 4.4), V(0, 5.2, 2.0), c))
    this.wantTarget.set(0, lerp(0.3, 0, c), 0)
  }

  private loop = (): void => {
    if (this.disposed) return
    this.raf = requestAnimationFrame(this.loop)
    if (document.hidden) return
    this.camPos.lerp(this.wantPos, 0.12)
    this.camTarget.lerp(this.wantTarget, 0.12)
    this.camera.position.copy(this.camPos).sub(this.camTarget).multiplyScalar(this.zoom).add(this.camTarget)
    this.camera.lookAt(this.camTarget)
    this.renderer.render(this.scene, this.camera)
  }

  dispose(): void {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (mesh.geometry) mesh.geometry.dispose()
    })
    this.topperTex.dispose()
    disposeMaterials()
    this.renderer.dispose()
  }
}
