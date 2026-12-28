import * as THREE from "three"
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js"
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js"
import { roles } from "../content"
import type { Shadows } from "./ground"
import { DISTANCE, type View } from "./kit"
import { pass, ribbon, steel } from "./materials"
import { clamp, damp, mix, smooth, wheel, wrap } from "./math"
import type { Prints } from "./prints"
import { Rope, type Frame } from "./rope"

/*
 * The ID passes: six cards on real, simulated straps, hung round an oval rail that turns to
 * bring the chosen one to the front. Beside their building they draw together, and the one in
 * front reaches out to tap the reader by its door.
 */

export const PASS: [number, number] = [1.78, 2.52]
const GAP = 0.09
const STRAP = 2.8
const HALF_STRAP = 0.082
const STEPS = 26
const RAISE = 6
/** How high a pass is lifted on its way over the others: a little more than its own height. */
const OVER = 3
/** How much further back those still to come hang than those that have been, and how far forward one is held to be tapped. */
const LEAN = 0.3
const FORWARD = 0.35
const TAU = Math.PI * 2

export type PassScore = { enter: number; leave: number; role: number; aside: number }
/** Seconds the pass takes to get to the reader, how long it is held there, and to hang where it was again. */
const REACH = 0.42
const TAP = 0.12
const BACK = 0.5
/** Where a pass is held to be tapped: a little in from its right edge, or near its foot on phones. */
const GRIP = { beside: [0.34, 0.42], above: [-0.16, 0.95] } as const

type Place = { x: number; y: number; z: number; k: number; spread: [number, number] }

type Pass = {
  rope: Rope
  root: THREE.Group
  card: THREE.Mesh
  strap: THREE.Mesh
  frame: Frame
  up: number
  /** How far it has been carried out of its place on the rail, and how far back that place is. */
  off: { x: number; y: number; z: number }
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
  /** Where they hang by themselves, and beside the building. */
  private apart: Place = { x: 0, y: 0, z: 0, k: 1, spread: [2.35, 1.95] }
  private beside: Place = this.apart
  private view: View | null = null
  /** Where the rail was across the room, and how fast it was going. */
  private was = 0
  private pace = 0
  /** How close together they hang, from 0 to 1. */
  private close = 0
  /** A pass on its way to the reader, since how many seconds and from where. */
  private going: { i: number; t: number; from: THREE.Vector3 } | null = null
  /** How much of the way out it is, and how far that is. */
  private out = 0
  private far = { x: 0, y: 0 }
  /** Held to the reader by hand, and not taken away from it yet. */
  private there = false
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
      strap.renderOrder = 60
      this.group.add(root, strap)
      const rope = new Rope({ length: STRAP, width: PASS[0], height: PASS[1] + GAP })
      return {
        rope,
        root,
        card: body,
        strap,
        frame: { origin: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] },
        up: 1,
        off: { x: 0, y: 0, z: 0 },
        flipped: false,
        haze: [cardMat, strapMat, clipMat].map((m) => m.uniforms.uHaze),
      }
    })
    this.group.visible = false
  }

  /**
   * `header` is its height in CSS pixels; `floor` is the height of the words under the passes on phones.
   * Returns how far across the screen the passes reach when they are beside the building.
   */
  fit(view: View, header: number, floor: number, hall: { left: number; right: number }) {
    this.view = view
    this.fade.value.set(view.y(header * 0.78), view.y(header * 1.6))
    const z = view.tall ? 0.2 : 0.9
    const top = view.y(view.tall ? view.stage * 0.165 : Math.max(view.stage * 0.245, header * 1.9))
    const near = (DISTANCE - z) / DISTANCE
    const k = view.tall ? Math.min(1, (view.half * 1.3) / PASS[0], (top - floor - 0.3) / (PASS[1] + GAP)) : Math.min(1.12, (view.half * 0.37) / PASS[0])
    this.apart = {
      x: view.tall ? 0 : view.half * 0.5 * near,
      y: top * near,
      z,
      k,
      spread: view.tall ? [(view.half * 0.98) / k, 1.7] : [Math.min(2.6, (view.half * 0.46) / k - PASS[0] / 2), 1.95],
    }
    // Beside the building there is a third of the room for them.
    const free = (hall.right - hall.left) / view.unit
    const small = view.tall ? k * 0.66 : Math.min(k, (free * 0.27 * near) / PASS[0])
    const half = (PASS[0] * small) / near / 2
    const x = view.x(hall.left) + (view.tall ? free * 0.03 : free * 0.045) + half
    this.beside = { x: x * near, y: top * near, z, k: small, spread: [0.3, 1.85] }
    return view.w / 2 + (x + half) * view.unit
  }
  /** Go from hanging apart to hanging beside the building, and take the straps along. */
  private settle(aside: number, dt: number) {
    const { apart, beside, group } = this
    const t = (this.close = smooth(0, 1, aside))
    const [x, y] = [mix(apart.x, beside.x, t), mix(apart.y, beside.y, t)]
    group.scale.setScalar(mix(apart.k, beside.k, t))
    group.position.set(x, y, mix(apart.z, beside.z, t))
    for (const k of [0, 1] as const) this.spread[k] = mix(apart.spread[k], beside.spread[k], t)
    // They lag behind when the rail sets off, and swing on when it stops.
    const pace = this.awake ? (x - this.was) / Math.max(dt, 0.004) / group.scale.x : 0
    if (this.awake) for (const p of this.items) p.rope.push(clamp((this.pace - pace) * 0.8, -1.2, 1.2), 0, 0)
    this.was = x
    this.pace = pace
    group.updateMatrixWorld()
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
    const slot = wrap(i - this.rack.at, roles.length)
    const a = (slot / roles.length) * TAU
    // Hanging close together there is no way round each other, so the one that has been at the front goes over the top.
    const over = this.close * OVER * smooth(0, 0.42, -slot) * (1 - smooth(0.7, 0.96, -slot))
    const out = this.going?.i === i ? this.out : 0
    const [x, y] = [this.far.x * out, this.far.y * out + over]
    const z = (Math.cos(a) - 1) * this.spread[1] + this.close * (FORWARD * out - LEAN * Math.sin(a))
    // It is carried there rather than pulled by its strap, which would fling it about. Sideways it may lag a little.
    p.rope.carry((x - p.off.x) * 0.7, y - p.off.y, (z - p.off.z) * this.close)
    p.off = { x, y, z }
    p.rope.anchor(Math.sin(a) * this.spread[0] + x, STRAP + p.up * RAISE + y, z)
    return a
  }

  /** Whether the rack has brought this one to the front. */
  fronts(i: number) {
    return Math.abs(wrap(this.rack.at - i, roles.length)) < 0.12
  }
  private get grip(): readonly [number, number] {
    return this.view?.tall ? GRIP.above : GRIP.beside
  }
  /** Where a pass is held just now, in the space they hang in. */
  private held(root: THREE.Group, out: THREE.Vector3) {
    const [u, v] = this.grip
    return out.set(u * PASS[0], -v * (PASS[1] + GAP), 0).applyMatrix4(root.matrix)
  }
  /** Send a pass to the reader. `update` tells when it gets there. */
  reach(i: number) {
    const { rope, root } = this.items[i]
    if (this.going || rope.held) return
    this.far = { x: 0, y: 0 }
    this.out = 0
    this.going = { i, t: 0, from: this.held(root, new THREE.Vector3()) }
  }
  /** The reader as seen from the camera, moved to where the passes hang, in their own space. */
  private meet(door: THREE.Vector3, out: THREE.Vector3) {
    const z = this.group.position.z + 0.1
    const t = (DISTANCE - z) / (DISTANCE - door.z)
    return this.group.worldToLocal(out.set(door.x * t, door.y * t, z))
  }

  /**
   * `sway` is how hard the page is being scrolled, and `door` where the reader is, if there is one.
   * Returns whether anything is moving, and leaves the pass that has just been tapped in `tapped`.
   */
  tapped: number | null = null
  update(dt: number, score: PassScore, lamp: THREE.Vector2, sway: number, door: THREE.Vector3 | null) {
    this.tapped = null
    const showing = score.enter > 0.001 && score.leave < 0.999
    if (showing && !this.awake) {
      this.rack = { at: score.role, speed: 0 }
      this.reset()
    }
    this.settle(score.aside, dt)
    this.awake = showing
    this.group.visible = showing
    if (!showing) {
      this.going = null
      return false
    }
    this.clock += dt
    this.knock(dt, score.role, door)
    wheel(this.rack, score.role, roles.length, dt)
    this.drift = damp(this.drift, sway, 8, dt)
    this.items.forEach((p, i) => {
      const slot = Math.abs(wrap(i - score.role, roles.length))
      const wanted = Math.max(1 - smooth(slot * 0.11, 0.62 + slot * 0.11, score.enter), smooth(slot * 0.1, 0.65 + slot * 0.1, score.leave))
      p.up = damp(p.up, wanted, 9, dt)
      const a = wrap(this.place(p, i) / TAU, 1) * TAU
      const front = slot === 0
      if (!front) p.flipped = false
      const tapping = this.going?.i === i
      p.rope.facing = (front ? lamp.x * 0.3 : a * mix(0.22, 0.05, this.close)) + (tapping ? this.out * 0.55 : 0) + (p.flipped ? Math.PI : 0)
      const breeze = this.clock * 0.8 + i * 2.1
      p.rope.push(Math.sin(breeze) * 0.3 * dt, 0, (Math.cos(breeze * 0.7) * 0.34 - this.drift * 0.9) * dt)
      // Hanging close together, those behind swing less, so that they stay behind.
      p.rope.calm = this.close * (front ? 0.8 : 3.5)
      p.rope.loose = p.rope.held ? 1 : Math.max(0, p.rope.loose - dt / 3.5)
      p.rope.step(dt)
      this.draw(p, clamp((1 - Math.cos(a)) * 0.2))
    })
    return true
  }

  /** Take a pass to the reader and let go of it there, or notice that the visitor has. */
  private knock(dt: number, role: number, door: THREE.Vector3 | null) {
    const { going } = this
    if (going) {
      const before = going.t
      going.t += dt
      const gone = REACH + TAP + BACK
      this.out = smooth(0, REACH, going.t) * (1 - smooth(REACH + TAP, gone, going.t))
      if (door && going.t < REACH) {
        this.meet(door, at)
        this.far = { x: at.x - going.from.x, y: at.y - going.from.y }
      }
      if (door && going.i === role && before < REACH && going.t >= REACH) this.tapped = role
      if (going.t > gone) this.going = null
      return
    }
    const { rope, root } = this.items[role]
    if (!door || !rope.held) return void (this.there = false)
    const away = this.meet(door, at).setZ(0).distanceTo(this.held(root, along).setZ(0))
    if (!this.there && away < 0.55) this.tapped = role
    this.there = away < (this.there ? 0.9 : 0.55)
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
        mix(0.15, 0.08, this.close),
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
