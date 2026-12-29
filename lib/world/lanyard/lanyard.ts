import * as THREE from "three"
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js"
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js"
import { journey } from "../../content"
import { DISTANCE, type View } from "../kit"
import { pass, SEAL, steel } from "../materials"
import { clamp, damp, easeInOut, mix, smooth } from "../math"
import type { Prints } from "../prints"
import { Rope, type Frame } from "../rope"
import { acrossAt, CLIP, covered, drawn, follow, hangs, hungAt, LANE, PARTS, pausing, pulled, reaches, RIBBONS, RING, sweep, upAt, type Stand, type Way } from "./plan"
import { cardShadow, hanging, ribbonShadow, satin, type Hanging } from "./satin"

/*
 * Six ribbons with an ID card on each. The room's camera stays where it is: the lanyard is moved past it, so
 * that everything else in the room is left alone. The cards hang on simulated straps and can be thrown.
 */

export const PASS = [1.78, 2.52] as const
const GAP = 0.09
/** From the middle of a card up to the clip it hangs on. */
const DROP = GAP + PASS[1] / 2
/** How much give there is above the clip: a hand on a card can take it this far, and the ribbon comes along. */
const SLACK = 1.5
const WALL = -4.6
const LAST = RIBBONS - 1

export type LanyardScore = { enter: number; along: number; hand: number }
export type Grip = { i: number; u: number; v: number; depth: number }
/** Where the disc on the last card is, for the one that comes off it. */
export type Seal = { p: THREE.Vector3; q: THREE.Quaternion; s: number }

type Ribbon = { way: Way; hung: Hanging; mesh: THREE.Mesh; shadow: THREE.Mesh }
type Card = {
  rope: Rope
  root: THREE.Group
  shadow: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  frame: Frame
  flipped: boolean
  /** It hangs in the picture, so it is being simulated. */
  awake: boolean
}

const at = new THREE.Vector3()
const ax = new THREE.Vector3()
const ay = new THREE.Vector3()
const az = new THREE.Vector3()
const m = new THREE.Matrix4()
const q = new THREE.Quaternion()
const euler = new THREE.Euler()
const one = new THREE.Vector3()

/** A strip along a ribbon, a little hollow, with everything its material wants to know. */
function strip({ at: p, along, across, wide, far, turns }: Way, dark: Float32Array) {
  const LANES = 4
  const n = (PARTS + 1) * (LANES + 1)
  const [position, normal, thread, shade] = [0, 1, 2, 3].map(() => new Float32Array(n * 3))
  const uv = new Float32Array(n * 2)
  const index: number[] = []
  for (let s = 0, i = 0; s <= PARTS; s++) {
    const o = s * 3
    const [tx, ty, tz, bx, by, bz] = [along[o], along[o + 1], along[o + 2], across[o], across[o + 1], across[o + 2]]
    const up = [tz * by - ty * bz, tx * bz - tz * bx, ty * bx - tx * by]
    for (let a = 0; a <= LANES; a++, i++) {
      const e = a / LANES - 0.5
      const off = 0.018 * (1 - 4 * e * e)
      const side = [bx, by, bz]
      const long = Math.hypot(1, e * 0.35)
      for (let c = 0; c < 3; c++) {
        position[i * 3 + c] = p[o + c] + side[c] * e * wide[s] + up[c] * off
        normal[i * 3 + c] = (up[c] + side[c] * e * 0.35) / long
        thread[i * 3 + c] = along[o + c]
      }
      uv.set([far[s], e + 0.5], i * 2)
      shade.set([dark[s], wide[s], turns[s]], i * 3)
      if (s < PARTS && a < LANES) index.push(i, i + LANES + 1, i + 1, i + 1, i + LANES + 1, i + LANES + 2)
    }
  }
  return geometry({ position: [position, 3], normal: [normal, 3], aAlong: [thread, 3], aShade: [shade, 3], uv: [uv, 2] }, index)
}
/** The shadow it throws on the wall: a softer line that leaves out the small turns. */
function cast({ at: p, wide, far }: Way) {
  const line = new Float32Array((PARTS + 1) * 2)
  const SPAN = 60
  for (let s = 0; s <= PARTS; s++) {
    const sum = [0, 0, 0]
    for (let j = -SPAN; j <= SPAN; j += 6) for (let c = 0; c < 3; c++) sum[c] += p[clamp(s + j, 0, PARTS) * 3 + c] / (SPAN / 3 + 1)
    const away = (sum[2] - WALL) * 0.42
    line.set([sum[0] + away * 0.4, sum[1] - away * 1.15], s * 2)
  }
  const n = (PARTS + 1) * 2
  const [position, shade] = [0, 1].map(() => new Float32Array(n * 3))
  const uv = new Float32Array(n * 2)
  const index: number[] = []
  for (let s = 0; s <= PARTS; s++) {
    const [a, b] = [Math.max(0, s - 26) * 2, Math.min(PARTS, s + 26) * 2]
    const [dx, dy] = [line[b] - line[a], line[b + 1] - line[a + 1]]
    const long = Math.hypot(dx, dy) || 1
    const away = p[s * 3 + 2] - WALL
    const half = (wide[s] + 0.35 + away * 0.16) / 2
    for (const e of [0, 1]) {
      const i = s * 2 + e
      const k = (e * 2 - 1) * half
      position.set([line[s * 2] - (dy / long) * k, line[s * 2 + 1] + (dx / long) * k, WALL], i * 3)
      shade.set([0, 1 / (1 + away * 0.06), 0], i * 3)
      uv.set([far[s], e], i * 2)
    }
    if (s < PARTS) index.push(s * 2, s * 2 + 2, s * 2 + 1, s * 2 + 1, s * 2 + 2, s * 2 + 3)
  }
  return geometry({ position: [position, 3], aShade: [shade, 3], uv: [uv, 2] }, index)
}
function geometry(parts: Record<string, [data: Float32Array, size: number]>, index: number[]) {
  const g = new THREE.BufferGeometry()
  for (const [name, [data, size]] of Object.entries(parts)) g.setAttribute(name, new THREE.BufferAttribute(data, size))
  g.setIndex(index)
  return g
}
function clipGeometry() {
  const crimp = new RoundedBoxGeometry(0.2, 0.085, 0.045, 2, 0.012).translate(0, 0.075, 0)
  const ring = new THREE.TorusGeometry(0.046, 0.0135, 10, 28)
  const tongue = new THREE.CylinderGeometry(0.016, 0.016, 0.07, 12).translate(0, -0.055, 0.012)
  return mergeGeometries([crimp, ring, tongue].map((g) => (g.index ? g.toNonIndexed() : g)))
}

export class Lanyard {
  readonly group = new THREE.Group()
  /** Only while there is one to come off. */
  readonly seal: Seal = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1 }
  private ribbons: Ribbon[] = []
  private cards: Card[] = []
  private foil: { value: number } = { value: 1 }
  private stand: Stand = { side: 1.95, away: DISTANCE, up: 0.15 }
  private view: View | null = null
  private eye = new THREE.Vector3()
  private look = new THREE.Vector3()
  private back = new THREE.Matrix4()
  private clock = 0
  private drift = 0
  private raised = 0
  private at = 0
  /** It may only be ready once the reader is here already: then it still draws itself in. */
  private born = 0

  /** Made a piece at a time, so that the page can still be scrolled meanwhile. */
  static async make(prints: Prints, breathe: () => Promise<void>) {
    const made = new Lanyard()
    const ways: Way[] = []
    for (let k = 0; k < RIBBONS; k++) ways.push(sweep(k))
    for (let k = 0; k < RIBBONS; k++) {
      await breathe()
      made.hang(ways, k, prints)
    }
    return made
  }
  private constructor() {
    this.group.matrixAutoUpdate = false
    this.group.visible = false
  }
  private hang(ways: Way[], k: number, prints: Prints) {
    const way = ways[k]
    const role = journey[k]
    const hung = hanging(hungAt(way, k))
    const stripes = k === LAST ? LANE.map((_, lane) => journey[LANE.indexOf(lane as (typeof LANE)[number])]) : null
    const mesh = new THREE.Mesh(strip(way, covered(ways, k)), satin(prints.of("woven"), k, role, stripes, hung))
    const shadow = new THREE.Mesh(cast(way), ribbonShadow(hung, way.far[PARTS]))
    shadow.renderOrder = -80
    mesh.frustumCulled = shadow.frustumCulled = false
    this.ribbons.push({ way, hung, mesh, shadow })

    const material = pass(prints.of(`front/${role}`), prints.of(`back/${role}`), PASS)
    if (k === LAST) this.foil = material.uniforms.uSeal as { value: number }
    const root = new THREE.Group()
    root.matrixAutoUpdate = false
    const body = new THREE.Mesh((this.shapes.card ??= new RoundedBoxGeometry(PASS[0], PASS[1], 0.05, 4, 0.024)), material)
    body.position.y = -DROP
    root.add(body, new THREE.Mesh((this.shapes.clip ??= clipGeometry()), steel()))
    const spot = new THREE.Mesh((this.shapes.spot ??= new THREE.PlaneGeometry(PASS[0] * 1.75, PASS[1] * 1.6)), cardShadow())
    spot.renderOrder = -79
    this.group.add(mesh, shadow, root, spot)
    this.cards.push({ rope: new Rope({ length: SLACK, width: PASS[0], height: PASS[1] + GAP }), root, shadow: spot, frame: { origin: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, flipped: false, awake: false })
  }
  private shapes: { card?: THREE.BufferGeometry; clip?: THREE.BufferGeometry; spot?: THREE.BufferGeometry } = {}

  /** Get it ready to be drawn, so that nothing has to be prepared once it is on screen. */
  async prepare(renderer: THREE.WebGLRenderer, camera: THREE.Camera, scene: THREE.Scene) {
    this.group.visible = true
    await renderer.compileAsync(this.group, camera, scene)
    this.group.visible = false
  }
  dispose() {
    this.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      o.geometry.dispose()
      ;(o.material as THREE.Material).dispose()
    })
  }

  /** `header` and `floor` are the heights on screen that the cards keep between: the bottom of the header and, on phones, the top of the words. */
  fit(view: View, header: number, floor: number) {
    this.view = view
    // Under a header that spans the whole of a narrow screen, the ribbons make lower bows.
    for (const { hung } of this.ribbons) hung.uSquat.value = view.tall ? 0.5 : 0
    if (!view.tall) {
      this.stand = { side: clamp(view.half * 0.343, 1.05, 2.4), away: DISTANCE, up: 0.15 }
      return
    }
    // As large as the width allows, with the words under it and its ribbon under the header.
    const [top, low] = [RING, CLIP.y - GAP - PASS[1]]
    const room = view.y(header) - 0.5 - (view.y(floor) + 0.14)
    const away = Math.max(8.5, ((PASS[0] + 0.1) * DISTANCE) / Math.min(view.half * 1.5, 2.2), ((top - low) * DISTANCE) / Math.max(room, 0.8))
    this.stand = { side: 0, away: away + CLIP.z, up: low - ((view.y(floor) + 0.14) * away) / DISTANCE }
  }

  /** `sway` is how hard the page is being scrolled. Returns whether anything is moving. */
  update(dt: number, { enter, along, hand }: LanyardScore, lamp: THREE.Vector2, sway: number) {
    const { group, view, eye, look, stand } = this
    const up = pulled(hand)
    group.visible = enter > 0 && up < 8.4 && view !== null
    if (!group.visible || !view) {
      for (const c of this.cards) c.awake = false
      return false
    }
    this.clock += dt
    this.born = Math.min(1, this.born + dt / 1.5)
    this.at = along

    // Where the reader would be, turned into where that puts the lanyard.
    const lean = follow(along, stand, view.half, view.tall, eye, look)
    m.lookAt(eye, look, group.up)
    q.setFromRotationMatrix(m).multiply(turned(0, 0, lean))
    this.back.compose(eye, q, one.setScalar(1)).invert()
    group.matrix.makeTranslation(0, 0, DISTANCE).multiply(this.back)
    group.updateMatrixWorld(true)

    const front = eye.x + stand.side + view.half + 2.6
    this.ribbons.forEach(({ way, hung, mesh, shadow }, k) => {
      const share = drawn(along, k) * easeInOut(clamp(this.born * 1.5))
      const seen = share > 0 && (k === LAST ? along > 3.2 : true)
      mesh.visible = shadow.visible = seen
      if (!seen) return
      const far = reaches(way, front)
      hung.uHead.value = far === Infinity ? (share < 1 ? way.far[PARTS] * share : 1e4) : far * share
      hung.uLift.value = up
      ;(shadow.material as THREE.ShaderMaterial).uniforms.uDeep.value = 1 - clamp(up / 2)
    })

    this.drift = damp(this.drift, sway, 8, dt)
    const now = pausing(along)
    this.cards.forEach((c, k) => this.swing(c, k, now - k, dt, lamp, up, hand))
    this.raised = up
    this.foil.value = 1 - clamp(hand / 0.02)
    return true
  }

  private swing(c: Card, k: number, past: number, dt: number, lamp: THREE.Vector2, up: number, hand: number) {
    const { rope, root } = c
    const come = Math.min(hangs(this.at, k), smooth(0.5, 1, this.born))
    const seen = come > 0.001 && past < 1.5
    root.visible = c.shadow.visible = seen
    if (!seen) {
      c.awake = c.flipped = false
      rope.release()
      return
    }
    const [x, y] = [acrossAt(k), upAt(k) + CLIP.y]
    rope.anchor(x, y + SLACK + up, CLIP.z)
    if (!c.awake) {
      rope.reset()
      c.awake = true
    } else rope.carry(0, up - this.raised, 0)
    const near = clamp(past, -1, 1)
    // The disc comes off its front.
    if (Math.abs(past) > 0.5 || hand > 0) c.flipped = false
    rope.facing = lamp.x * 0.3 - near * 0.35 - 0.06 + (c.flipped ? Math.PI : 0)
    const breeze = this.clock * 0.8 + k * 2.1
    rope.push((Math.sin(breeze) * 0.4 - this.drift * 1.6) * dt, 0, (Math.cos(breeze * 0.7) * 0.5 - this.drift * 0.4) * dt)
    rope.loose = rope.held ? 1 : Math.max(0, rope.loose - dt / 3.5)
    rope.step(dt)

    const { origin, x: fx, y: fy, z: fz } = rope.frame(c.frame)
    root.matrix.makeBasis(ax.fromArray(fx), ay.fromArray(fy), az.fromArray(fz)).setPosition(origin[0], origin[1], origin[2])
    if (come < 1) {
      // It turns round once on its way in.
      const off = 1 - come
      root.matrix.multiply(m.compose(at.set(0, 0, 0), turned(off * 0.9, off * -2.6, off * 0.5), one.setScalar(mix(0.35, 1, come))))
    }
    root.updateMatrixWorld(true)
    const pull = this.ribbons[k].hung.uPull.value.set(origin[0] - x, origin[1] - up - y, origin[2] - CLIP.z)
    c.shadow.position.set(x + 0.95 + pull.x - fy[0] * DROP, y - 3.2 + pull.y + up + (1 - fy[1]) * DROP, WALL + 0.01)
    c.shadow.updateMatrixWorld()
    const { uIn, uDeep } = c.shadow.material.uniforms
    // Once a card is out of the picture, so is its shadow.
    uIn.value = come * (1 - smooth(0.3, 0.7, past))
    uDeep.value = 1 - clamp(up / 2)
    if (k !== LAST) return
    const { p, q: facing } = this.seal
    root.matrixWorld.decompose(p, facing, one)
    this.seal.s = SEAL.radius * one.x
    p.set(PASS[0] * SEAL.across, -DROP, 0.03).applyMatrix4(root.matrixWorld)
  }

  private inverse = new THREE.Matrix4()
  private ray = new THREE.Ray()
  /** The nearest card under a ray, with the point touched. */
  pick(ray: THREE.Ray): Grip | null {
    let best: Grip | null = null
    if (!this.group.visible) return best
    this.cards.forEach(({ root, awake }, i) => {
      if (!awake) return
      this.ray.copy(ray).applyMatrix4(this.inverse.copy(root.matrixWorld).invert())
      const t = -this.ray.origin.z / this.ray.direction.z
      if (!(t > 0)) return
      this.ray.at(t, at)
      const u = at.x / PASS[0]
      const v = -at.y / (PASS[1] + GAP)
      if (Math.abs(u) > 0.5 || v < 0 || v > 1) return
      const depth = at.applyMatrix4(root.matrixWorld).distanceTo(ray.origin)
      if (!best || depth < best.depth) best = { i, u, v, depth }
    })
    return best
  }
  /** Take the held point of a card to where the ray is now. */
  drag({ i, u, v, depth }: Grip, ray: THREE.Ray) {
    ray.at(depth, at)
    at.z += 0.3
    at.applyMatrix4(this.inverse.copy(this.group.matrixWorld).invert())
    this.cards[i].rope.pull(at.x, at.y, at.z, u, v)
  }
  drop({ i }: Grip) {
    this.cards[i].rope.release()
  }
  flip(i: number) {
    const c = this.cards[i]
    c.flipped = !c.flipped
    c.rope.push(0, 0.6, 0.5)
  }
}

const quaternion = new THREE.Quaternion()
const turned = (x: number, y: number, z: number) => quaternion.setFromEuler(euler.set(x, y, z))
