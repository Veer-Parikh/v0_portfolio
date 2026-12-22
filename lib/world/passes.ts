import * as THREE from "three"
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js"
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js"
import { roles } from "../content"
import type { Shadows } from "./ground"
import { DISTANCE, type View } from "./kit"
import { pass, ribbon, steel } from "./materials"
import { clamp, damp, smooth, wheel, wrap } from "./math"
import type { Prints } from "./prints"
import { Rope, type Frame } from "./rope"

/*
 * The ID passes: six cards on real, simulated straps, hung round an oval rail that turns to
 * bring the chosen one to the front.
 */

export const PASS: [number, number] = [1.78, 2.52]
const GAP = 0.09
const STRAP = 2.8
const HALF_STRAP = 0.082
const STEPS = 26
const RAISE = 6
const TAU = Math.PI * 2

export type PassScore = { enter: number; leave: number; role: number }

type Pass = {
  rope: Rope
  root: THREE.Group
  card: THREE.Mesh
  strap: THREE.Mesh
  frame: Frame
  up: number
  flipped: boolean
  haze: THREE.IUniform[]
}

const node = [0, 1, 2, 3].map(() => new THREE.Vector3())
const at = new THREE.Vector3()
const along = new THREE.Vector3()
const side = new THREE.Vector3()
const out = new THREE.Vector3()
const basis = new THREE.Matrix4()
const ax = new THREE.Vector3()
const ay = new THREE.Vector3()
const az = new THREE.Vector3()

function clipGeometry() {
  const crimp = new RoundedBoxGeometry(0.2, 0.085, 0.045, 2, 0.012).translate(0, 0.075, 0)
  const ring = new THREE.TorusGeometry(0.046, 0.0135, 10, 28).translate(0, 0.0, 0)
  const tongue = new THREE.CylinderGeometry(0.016, 0.016, 0.07, 12).translate(0, -0.055, 0.012)
  return mergeGeometries([crimp, ring, tongue].map((g) => (g.index ? g.toNonIndexed() : g)))
}

export class Passes {
  readonly group = new THREE.Group()
  readonly items: Pass[]
  private rack = { at: 0, speed: 0 }
  private clock = 0
  private spread: [number, number] = [2.35, 1.95]
  private awake = false
  private drift = 0
  /** The straps fade out before they reach the menu, so its words stay readable. */
  private fade = { value: new THREE.Vector2(9, 8) }

  constructor(prints: Prints) {
    const card = new RoundedBoxGeometry(PASS[0], PASS[1], 0.05, 4, 0.024)
    const clip = clipGeometry()
    this.items = roles.map((role, i) => {
      const cardMat = pass(prints.of(`front/${i}`), prints.of(`back/${i}`), PASS, new THREE.Color(role.strap))
      const strapMat = ribbon(prints.of("straps"), this.fade)
      const clipMat = steel()
      const root = new THREE.Group()
      root.matrixAutoUpdate = false
      const body = new THREE.Mesh(card, cardMat)
      body.position.y = -GAP - PASS[1] / 2
      root.add(body, new THREE.Mesh(clip, clipMat))
      const g = new THREE.BufferGeometry()
      const n = (STEPS + 1) * 2
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage))
      g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage))
      const uv = new Float32Array(n * 2)
      const index: number[] = []
      for (let s = 0; s <= STEPS; s++) {
        for (const e of [0, 1]) {
          const o = (s * 2 + e) * 2
          uv[o] = (s / STEPS) * 1.55
          uv[o + 1] = 1 - (i + (e ? 0.96 : 0.04)) / roles.length
        }
        if (s < STEPS) index.push(s * 2, s * 2 + 2, s * 2 + 1, s * 2 + 1, s * 2 + 2, s * 2 + 3)
      }
      g.setAttribute("uv", new THREE.BufferAttribute(uv, 2))
      g.setIndex(index)
      const strap = new THREE.Mesh(g, strapMat)
      strap.frustumCulled = false
      this.group.add(root, strap)
      const rope = new Rope({ length: STRAP, width: PASS[0], height: PASS[1] + GAP })
      return {
        rope,
        root,
        card: body,
        strap,
        frame: { origin: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] },
        up: 1,
        flipped: false,
        haze: [cardMat, strapMat, clipMat].map((m) => m.uniforms.uHaze),
      }
    })
    this.group.visible = false
  }

  /** `header` is its height in CSS pixels; `floor` is the height of the words under the passes on phones. */
  fit(view: View, header: number, floor: number) {
    this.fade.value.set(view.y(header * 0.78), view.y(header * 1.6))
    const z = view.tall ? 0.2 : 0.9
    const top = view.y(view.tall ? view.stage * 0.165 : Math.max(view.stage * 0.245, header * 1.9))
    const near = (DISTANCE - z) / DISTANCE
    const k = view.tall ? Math.min(1, (view.half * 1.3) / PASS[0], (top - floor - 0.3) / (PASS[1] + GAP)) : Math.min(1.12, (view.half * 0.37) / PASS[0])
    this.group.scale.setScalar(k)
    this.group.position.set(view.tall ? 0 : view.half * 0.5 * near, top * near, z)
    this.spread = view.tall ? [(view.half * 0.98) / k, 1.7] : [Math.min(2.6, (view.half * 0.46) / k - PASS[0] / 2), 1.95]
  }

  /** Hang everything out of sight, ready to drop in. */
  private reset() {
    this.items.forEach((p, i) => {
      p.up = 1
      this.place(p, i)
      p.rope.reset()
    })
  }
  private place(p: Pass, i: number) {
    const a = ((i - this.rack.at) / roles.length) * TAU
    p.rope.anchor(Math.sin(a) * this.spread[0], STRAP + p.up * RAISE, (Math.cos(a) - 1) * this.spread[1])
    return a
  }

  /** `sway` is how hard the page is being scrolled. */
  update(dt: number, score: PassScore, lamp: THREE.Vector2, sway: number) {
    const showing = score.enter > 0.001 && score.leave < 0.999
    if (showing && !this.awake) {
      this.rack = { at: score.role, speed: 0 }
      this.reset()
    }
    this.awake = showing
    this.group.visible = showing
    if (!showing) return false
    this.clock += dt
    wheel(this.rack, score.role, roles.length, dt)
    this.drift = damp(this.drift, sway, 8, dt)
    this.items.forEach((p, i) => {
      const slot = Math.abs(wrap(i - score.role, roles.length))
      const wanted = Math.max(1 - smooth(slot * 0.11, 0.62 + slot * 0.11, score.enter), smooth(slot * 0.1, 0.65 + slot * 0.1, score.leave))
      p.up = damp(p.up, wanted, 9, dt)
      const a = wrap(this.place(p, i) / TAU, 1) * TAU
      const front = slot === 0
      if (!front) p.flipped = false
      p.rope.facing = (front ? lamp.x * 0.3 : a * 0.22) + (p.flipped ? Math.PI : 0)
      const breeze = this.clock * 0.8 + i * 2.1
      p.rope.push(Math.sin(breeze) * 0.3 * dt, 0, (Math.cos(breeze * 0.7) * 0.34 - this.drift * 0.9) * dt)
      p.rope.loose = p.rope.held ? 1 : Math.max(0, p.rope.loose - dt / 3.5)
      p.rope.step(dt)
      this.draw(p, clamp((1 - Math.cos(a)) * 0.2))
    })
    return true
  }

  private draw(p: Pass, haze: number) {
    const { origin, x, y, z } = p.rope.frame(p.frame)
    basis.makeBasis(ax.fromArray(x), ay.fromArray(y), az.fromArray(z)).setPosition(origin[0], origin[1], origin[2])
    p.root.matrix.copy(basis)
    p.root.matrixWorldNeedsUpdate = true
    for (const u of p.haze) u.value = haze

    // A smooth curve through the rope's nodes, twisting from the rail to the card.
    const points = p.rope.p
    const links = p.rope.links
    const position = p.strap.geometry.attributes.position as THREE.BufferAttribute
    const normal = p.strap.geometry.attributes.normal as THREE.BufferAttribute
    for (let s = 0; s <= STEPS; s++) {
      const f = (s / STEPS) * links
      const i = Math.min(links - 1, Math.floor(f))
      const t = f - i
      for (let k = 0; k < 4; k++) node[k].fromArray(points, clamp(i + k - 1, 0, links) * 3)
      const t2 = t * t
      const t3 = t2 * t
      at.set(0, 0, 0)
        .addScaledVector(node[0], (-t3 + 2 * t2 - t) / 2)
        .addScaledVector(node[1], (3 * t3 - 5 * t2 + 2) / 2)
        .addScaledVector(node[2], (-3 * t3 + 4 * t2 + t) / 2)
        .addScaledVector(node[3], (t3 - t2) / 2)
      along.subVectors(node[2], node[1]).normalize()
      side.set(1, 0, 0).lerp(ax, (s / STEPS) ** 1.5)
      side.addScaledVector(along, -side.dot(along)).normalize()
      out.crossVectors(side, along).negate()
      if (s === STEPS) at.addScaledVector(ay, 0.05)
      const o = s * 2
      position.setXYZ(o, at.x - side.x * HALF_STRAP, at.y - side.y * HALF_STRAP, at.z - side.z * HALF_STRAP)
      position.setXYZ(o + 1, at.x + side.x * HALF_STRAP, at.y + side.y * HALF_STRAP, at.z + side.z * HALF_STRAP)
      normal.setXYZ(o, out.x, out.y, out.z)
      normal.setXYZ(o + 1, out.x, out.y, out.z)
    }
    position.needsUpdate = normal.needsUpdate = true
  }

  shadows(s: Shadows, lamp: THREE.Vector2) {
    if (!this.group.visible) return
    const { x: gx, y: gy, z: gz } = this.group.position
    const k = this.group.scale.x
    const wall = -4.4
    for (const p of this.items) {
      const { origin, x, y } = p.frame
      const drop = (GAP + PASS[1] / 2) * k
      const cx = gx + origin[0] * k - y[0] * drop
      const cy = gy + origin[1] * k - y[1] * drop
      const cz = gz + origin[2] * k - y[2] * drop
      // Cast by a light above the reader's left shoulder that leans with the pointer.
      const far = (cz - wall) / (13 - cz)
      const g = 1 + far
      s.card(
        [cx + (cx + 2 - lamp.x * 2.4) * far, cy + (cy - 3 - lamp.y * 1.4) * far, wall],
        [x[0] * PASS[0] * 0.72 * k * g, x[1] * PASS[0] * 0.72 * k * g, 0],
        [y[0] * PASS[1] * 0.66 * k * g, y[1] * PASS[1] * 0.66 * k * g, 0],
        0.15,
      )
    }
  }

  private inverse = new THREE.Matrix4()
  private ray = new THREE.Ray()
  /** Nearest pass under a ray, with the point touched. */
  pick(ray: THREE.Ray) {
    let best: { i: number; u: number; v: number; depth: number } | null = null
    if (!this.group.visible) return best
    this.items.forEach((p, i) => {
      this.inverse.copy(p.root.matrixWorld).invert()
      this.ray.copy(ray).applyMatrix4(this.inverse)
      const t = -this.ray.origin.z / this.ray.direction.z
      if (!(t > 0)) return
      this.ray.at(t, at)
      const u = at.x / PASS[0]
      const v = -at.y / (PASS[1] + GAP)
      if (Math.abs(u) > 0.5 || v < 0 || v > 1) return
      const depth = at.applyMatrix4(p.root.matrixWorld).distanceTo(ray.origin)
      if (!best || depth < best.depth) best = { i, u, v, depth }
    })
    return best as { i: number; u: number; v: number; depth: number } | null
  }
  /** Drag the held point of a pass to where the ray crosses its depth. */
  drag(i: number, ray: THREE.Ray, u: number, v: number, depth: number) {
    ray.at(depth, at)
    at.z += 0.3
    this.group.worldToLocal(at)
    this.items[i].rope.pull(at.x, at.y, at.z, u, v)
  }
  drop(i: number) {
    this.items[i].rope.release()
  }
  flip(i: number) {
    const p = this.items[i]
    p.flipped = !p.flipped
    p.rope.push(0, 0.6, 0.5)
  }
}
