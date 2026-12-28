import * as THREE from "three"
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js"
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js"
import { projects } from "../projects"
import type { Layout } from "../stage"
import { SHEET } from "./art"
import type { Shadows } from "./ground"
import { applyPose, DISTANCE, Flight, mixPose, newPose, turn, type Pose, type View } from "./kit"
import { disc as discMaterial, DISC_X, glass, plastic, print } from "./materials"
import { chance, clamp, damp, dwell, easeIn, easeInOut, easeOut, shorter, smooth, wrap } from "./math"
import type { Prints } from "./prints"

/*
 * The project discs and their jewel cases. Three copies of the seven projects make the shelf
 * endless; the copy nearest the middle of each is the one that gets unboxed and toured.
 */

const COUNT = projects.length
const TOTAL = COUNT * 3
const W = 1.42
const H = 1.25
const D = 0.105
const DISC = 0.6
/** Top of the tray, where a disc rests. */
const REST = -D / 2 + D * 0.62
const OPEN = 2.98
const TAU = Math.PI * 2

/** Distance between neighbours, as a multiple of the case size. */
const PITCH: Record<Layout, number> = { shelf: 0.52, wave: 0.7, arc: 0.74, skewed: 0.5 }

export type Mode = { kind: "home" } | { kind: "project"; index: number } | { kind: "missing" }
export const sameMode = (a: Mode, b: Mode) => (a.kind === "project" ? b.kind === "project" && a.index === b.index : a.kind === b.kind)
/** How far each part of the Work scroll has got. */
export type WorkScore = { unbox: number; station: number; exit: number }

const plain = (g: THREE.BufferGeometry) => {
  const out = g.index ? g.toNonIndexed() : g
  for (const name of Object.keys(out.attributes)) if (!["position", "normal", "uv"].includes(name)) out.deleteAttribute(name)
  return out
}
function trayGeometry() {
  const hub = new THREE.CylinderGeometry(0.188, 0.196, 0.02, 40).rotateX(Math.PI / 2).translate(DISC_X, 0, REST + 0.008)
  const post = new THREE.CylinderGeometry(0.076, 0.084, 0.05, 32).rotateX(Math.PI / 2).translate(DISC_X, 0, REST + 0.02)
  const tray = new RoundedBoxGeometry(W, H, D * 0.62, 3, 0.018).translate(0, 0, -D / 2 + D * 0.31)
  return mergeGeometries([tray, hub, post].map(plain))
}
function sheetGeometry() {
  const plane = (w: number, h: number, [x0, y0, x1, y1]: readonly number[]) => {
    const g = new THREE.PlaneGeometry(w, h)
    const uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, (x0 + uv.getX(i) * (x1 - x0)) / 1024, 1 - (y1 - uv.getY(i) * (y1 - y0)) / 1024)
    return g
  }
  const edge = plane(D * 0.92, H - 0.03, SHEET.spine).rotateY(-Math.PI / 2).translate(-W / 2 - 0.002, 0, 0)
  const back = plane(W - 0.03, H - 0.03, SHEET.back).rotateY(Math.PI).translate(0, 0, -D / 2 - 0.002)
  return mergeGeometries([edge, back].map(plain))
}
function lidGeometry() {
  const panel = new RoundedBoxGeometry(W - 0.012, H, 0.022, 3, 0.01).translate(W / 2, 0, 0)
  const rail = (w: number, h: number, x: number, y: number) => {
    const g = new THREE.BoxGeometry(w, h, 0.034).translate(x, y, -0.006)
    const uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 2, 2)
    return g
  }
  const wide = W - 0.012
  return mergeGeometries(
    [panel, rail(0.03, H, 0.02, 0), rail(0.03, H, W - 0.02, 0), rail(wide, 0.026, W / 2, H / 2 - 0.013), rail(wide, 0.026, W / 2, 0.013 - H / 2)].map(plain),
  )
}
/** A flat ring of radius 1 with real edges, inside and out. */
export function discGeometry(n = 128) {
  const position: number[] = []
  const normal: number[] = []
  const index: number[] = []
  const ring = (r0: number, z0: number, r1: number, z1: number, facing: (c: number, s: number) => number[], flip: boolean) => {
    const base = position.length / 3
    for (let i = 0; i <= n; i++) {
      const c = Math.cos((i / n) * TAU)
      const s = Math.sin((i / n) * TAU)
      position.push(c * r0, s * r0, z0, c * r1, s * r1, z1)
      normal.push(...facing(c, s), ...facing(c, s))
      if (i === n) break
      const k = base + i * 2
      if (flip) index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3)
      else index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
    }
  }
  const t = 0.0105
  ring(0.15, t, 1, t, () => [0, 0, 1], false)
  ring(0.15, -t, 1, -t, () => [0, 0, -1], true)
  ring(1, -t, 1, t, (c, s) => [c, s, 0], true)
  ring(0.15, -t, 0.15, t, (c, s) => [-c, -s, 0], false)
  const g = new THREE.BufferGeometry()
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3))
  g.setIndex(index)
  return g
}

type Case = {
  project: number
  root: THREE.Group
  lid: THREE.Group
  insert: THREE.Mesh
  disc: THREE.Mesh
  move: Flight
  discMove: Flight
  /** Hinge angle as a share of fully open, and its speed. */
  open: number
  swing: number
  lift: number
  push: number
  spin: number
  /** Where it goes to be out of the way. */
  out: THREE.Vector3
  /** Height of the disc above its slot while it is being dropped in. */
  above: number
  dropAt: number
}

const target = newPose()
const other = newPose()
const discTarget = newPose()
const free = newPose()
const v = new THREE.Vector3()
const q = new THREE.Quaternion()
const FLIP = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI)
const Z = new THREE.Vector3(0, 0, 1)

export class Collection {
  readonly group = new THREE.Group()
  readonly cases: Case[]
  mode: Mode = { kind: "home" }
  layout: Layout = "shelf"
  /** Case under the pointer, if any. */
  hover: number | null = null
  dragging = false
  /** Which way the opened case is turned. */
  readonly orbit = { yaw: -0.2, pitch: 0.07, vy: 0, vp: 0 }
  /** How far the opened case has been laid down and put away, to make room for the project's world. */
  sunk = 0
  /** The disc has been taken out of its opened case to look at the back. */
  out = false
  /** The shelf waits off stage, with its discs far away, until the opening has played. */
  waiting = false

  private offset = 3
  private glide = 0
  private clock = 0
  private scale = 1.6
  private base = 0
  private floor = -1
  private outside = 0
  /** For each project, the case that goes on tour and its place in the row (0 is leftmost). */
  private tour: number[]
  private rank: number[]
  private touring = false
  private chosen = 3
  /** The room's current view of the tour, for shadows, floods and hit tests. */
  readonly stage = { r: 2.2, x: 1.8, y: 0.1, step: 9.5, top: 2.7 }

  constructor(prints: Prints) {
    const tray = trayGeometry()
    const sheet = sheetGeometry()
    const lid = lidGeometry()
    const page = new THREE.PlaneGeometry(W - 0.13, H - 0.13).rotateY(Math.PI).translate(W / 2, 0, -0.0125)
    const round = discGeometry()
    const trayMat = plastic()
    const glassMat = glass()
    const mats = projects.map((_, i) => ({
      sheet: print(prints.of(`sheet/${i}`)),
      insert: print(prints.of(`insert/${i}`)),
      disc: discMaterial(prints.of(`label/${i}`)),
    }))
    this.cases = Array.from({ length: TOTAL }, (_, j) => {
      const project = j % COUNT
      const root = new THREE.Group()
      const hinge = new THREE.Group()
      hinge.position.set(-W / 2, 0, D / 2 - 0.012)
      const cover = new THREE.Mesh(lid, glassMat)
      cover.renderOrder = 6
      const insert = new THREE.Mesh(page, mats[project].insert)
      hinge.add(cover, insert)
      root.add(new THREE.Mesh(tray, trayMat), new THREE.Mesh(sheet, mats[project].sheet), hinge)
      const disc = new THREE.Mesh(round, mats[project].disc)
      disc.renderOrder = 4
      this.group.add(root, disc)
      return {
        project,
        root,
        lid: hinge,
        insert,
        disc,
        move: new Flight(),
        discMove: new Flight(),
        open: 0,
        swing: 0,
        lift: 0,
        push: 0,
        spin: 0,
        out: new THREE.Vector3(),
        above: 0,
        dropAt: -1,
      }
    })
    this.tour = projects.map((_, i) => i)
    this.rank = projects.map((_, i) => i)
  }

  private pickTour() {
    this.touring = true
    this.tour = projects.map((_, i) => this.nearest(i))
    const order = [...this.tour].sort((a, b) => this.slot(a) - this.slot(b))
    this.rank = this.tour.map((j) => order.indexOf(j))
  }

  /** Slot distance from the middle of the shelf. */
  private slot(j: number) {
    return wrap(j - this.offset, TOTAL)
  }
  nearest(project: number) {
    let best = project
    for (let j = project; j < TOTAL; j += COUNT) if (Math.abs(this.slot(j)) < Math.abs(this.slot(best))) best = j
    return best
  }

  /** Fit the shelf, then the tour, into the gaps the page leaves for them (world heights). */
  fit(view: View, top: number, bottom: number, tourTop: number, tourBottom: number) {
    // Spines are half a case nearer the reader than the middle of the shelf, so they look bigger.
    const room = (top - bottom) * 0.86
    this.scale = clamp((DISTANCE * room) / (DISTANCE * H + (W / 2) * room), 0.55, 2.7)
    this.floor = ((bottom + 0.09) * (DISTANCE - (W / 2) * this.scale)) / DISTANCE
    this.base = this.floor + (H * this.scale) / 2
    const { stage } = this
    if (view.tall) {
      // The name stands above its disc, and the two share what is left over.
      const space = tourTop - tourBottom
      const name = Math.min(space * 0.27, 1.05)
      stage.r = Math.min(view.half * 0.84, 1.5, (space - name) / 2 - 0.1)
      stage.x = view.half * 0.1
      stage.y = tourTop - name - stage.r - Math.max(0.05, (space - name - stage.r * 2) * 0.3)
      stage.top = tourTop
    } else {
      stage.r = Math.min(2.08, view.half * 0.5)
      stage.x = view.half * 0.33
      stage.y = 0.02
    }
    stage.step = Math.max(stage.r * 2.6, view.half * 1.72)
  }

  drag(px: number, view: View) {
    const slots = px / (PITCH[this.layout] * this.scale * view.unit)
    this.offset -= slots
    return slots
  }
  /** Let go of the shelf at this many slots a second. */
  fling(speed: number) {
    this.glide = clamp(-speed, -14, 14)
  }
  /** Stop whatever a throw left moving. Returns whether the shelf was going too fast to pick from. */
  stop() {
    const spinning = Math.abs(this.glide) > 1.5
    this.glide = this.orbit.vy = this.orbit.vp = 0
    return spinning
  }

  arrange(layout: Layout) {
    if (layout === this.layout) return
    this.layout = layout
    if (this.mode.kind !== "home") return
    this.cases.forEach((c, j) => {
      const k = this.slot(j)
      c.move.start({
        seconds: 1,
        delay: Math.min(0.42, Math.abs(k) * 0.045),
        arc: [0, (j % 2 ? 1 : -1) * 0.25, 1.1],
        tumble: [0, k < 0 ? -1 : 1, 0],
      })
    })
  }

  /** Where a case waits, under the floor. */
  private below(j: number, out: Pose) {
    out.p.set(this.slot(j) * 1.3, this.base - 4.6, -1.5)
    turn(out.q, 0.5, Math.PI / 2, 0)
    out.s = this.scale
    return out
  }
  /** Where a disc waits, too far away to see. */
  private afar(j: number, out: Pose) {
    const a = j * 2.39996
    out.p.set(Math.cos(a) * 2.5, Math.sin(a) * 2.5, -70 - chance(j) * 16)
    turn(out.q, chance(j + 3) * 6, chance(j + 5) * 6, 0)
    out.s = this.scale
    return out
  }

  /** First appearance: discs burst out of the distance, sweep past and drop into their cases. */
  arrive() {
    this.waiting = false
    // Nothing else moves by this clock until the discs are here, so every arrival is the same.
    this.clock = 0
    this.cases.forEach((c, j) => {
      const k = Math.abs(this.slot(j))
      const from = newPose()
      c.move.enter(this.below(j, from), { seconds: 0.9, delay: 0.15 + k * 0.05, ease: easeOut })
      const a = j * 2.39996
      const seconds = 1.45 + k * 0.075
      c.discMove.enter(this.afar(j, from), {
        seconds,
        swirl: 1.7,
        arc: [Math.cos(a + 0.8) * 2.3, Math.sin(a + 0.8) * 1.5 + 0.7, 24],
        tumble: [chance(j) > 0.5 ? 1 : -1, 1, 0],
        ease: (t) => 1 - (1 - t) ** 2.1,
      })
      c.above = 1
      c.dropAt = this.clock + seconds - 0.1
    })
  }

  /** Back to where they came from: the discs into the distance, and the cases through the floor. */
  depart() {
    this.waiting = true
    this.hover = null
    this.glide = 0
    this.cases.forEach((c, j) => {
      const k = Math.abs(this.slot(j))
      c.above = 0
      c.dropAt = -1
      c.move.start({ seconds: 0.6, delay: 0.12 + k * 0.015, ease: easeIn })
      c.discMove.start({ seconds: 0.75, delay: k * 0.015, swirl: -1.7, ease: easeIn })
    })
  }
  /** Be on the shelf already, for a visit that starts further down. */
  settle() {
    this.waiting = false
    this.cases.forEach((c) => {
      c.move.settle()
      c.discMove.settle()
    })
  }

  /** Change what the collection is doing. Everything flies from where it is. */
  go(next: Mode, score: WorkScore, picked?: number) {
    const was = this.mode
    if (sameMode(was, next)) return
    this.mode = next
    this.waiting = false
    if (this.out) this.takeOut()
    this.hover = null
    this.cases.forEach((c) => {
      c.above = 0
      c.dropAt = -1
    })
    if (next.kind === "home") {
      if (score.unbox > 0 && !this.touring) this.pickTour()
      const touring = this.touring
      this.cases.forEach((c, j) => {
        const mine = j === this.chosen
        c.move.start(
          mine
            ? { seconds: 1.05, delay: 0.22, arc: [0, 0, 1.4] }
            : { seconds: 1, delay: 0.16 + Math.abs(this.slot(j)) * 0.035, ease: easeOut },
        )
        if (touring) c.discMove.start({ seconds: 1.15, delay: mine ? 0.05 : 0, arc: [0, 0.5, 1.6], tumble: [0, mine ? 1 : 0, 0] })
      })
      return
    }

    Object.assign(this.orbit, { yaw: -0.2, pitch: 0.07, vy: 0, vp: 0 })
    if (was.kind === "project" && next.kind === "project") {
      // Swap: the old case leaves on one side while the new one arrives from the other.
      const side = shorter(was.index, next.index, COUNT)
      const old = this.cases[this.chosen]
      old.out.set(-side * 13, 0.4, -1)
      old.move.start({ seconds: 0.95, arc: [0, 0.3, 0] })
      this.chosen = this.touring ? this.tour[next.index] : this.nearest(next.index)
      const c = this.cases[this.chosen]
      if (c.root.visible) {
        // Called back while still on its way out: it turns round where it is.
        c.move.start({ seconds: 1, arc: [0, 0.3, 0] })
        return
      }
      const from = newPose()
      from.p.set(side * 13, 0.5, 1)
      turn(from.q, 0, -side * 1.4, 0)
      from.s = 2
      c.open = c.swing = 0
      c.move.enter(from, { seconds: 1.15, delay: 0.12, ease: easeOut })
      c.discMove.settle()
      return
    }
    const project = next.kind === "project" ? next.index : 0
    this.chosen = picked ?? (this.touring ? this.tour[project] : this.nearest(project))
    this.cases.forEach((c, j) => {
      const k = this.slot(j)
      if (j === this.chosen) {
        c.move.start({ seconds: 1.15, arc: [0, this.touring ? 0.8 : 0.35, 1.7] })
        if (this.touring) c.discMove.start({ seconds: 1.15, arc: [-0.6, 0.7, 1.5], tumble: [0, 1, 0] })
      } else {
        const a = k === 0 ? 1.2 : Math.atan2(chance(j) - 0.35, Math.sign(k) * 0.9)
        c.out.set(Math.cos(a) * 12, Math.sin(a) * 9, 2 + chance(j + 2) * 3)
        c.move.start({ seconds: 0.8, delay: Math.min(0.25, Math.abs(k) * 0.025), ease: easeIn, tumble: [0, chance(j) > 0.5 ? 1 : 0, 0] })
        if (this.touring) c.discMove.start({ seconds: 0.7, ease: easeIn })
      }
    })
    if (was.kind === "home" && this.clock < 0.1) {
      // Opened straight from a link: come in from off stage.
      const c = this.cases[this.chosen]
      const from = newPose()
      from.p.set(-6, 2.6, -16)
      turn(from.q, 0.6, 2.6, 0.5)
      from.s = 1.6
      c.move.enter(from, { seconds: 1.5, delay: 0.1, swirl: 1.1, ease: easeOut })
      this.cases.forEach((o, j) => {
        if (j === this.chosen) return
        const off = newPose()
        off.p.copy(o.out)
        o.move.enter(off)
      })
    }
  }

  /** Where a case stands on the shelf, before scrolling starts to take it apart. */
  private shelved(j: number, out: Pose) {
    const c = this.cases[j]
    const k = this.slot(j)
    const s = this.scale
    const far = Math.abs(k)
    const x = k * PITCH[this.layout] * s
    if (this.layout === "shelf") {
      out.p.set(x, this.base, -Math.min(far, 3) * 0.07 * s)
      turn(out.q, 0, Math.PI / 2 + Math.tanh(k / 2) * 0.14 - c.lift * 0.62, 0)
      out.p.z += c.lift * 0.42 * s
      out.p.y += c.lift * 0.13 * s
    } else if (this.layout === "wave") {
      const phase = k * 0.62 - this.clock * 0.55
      out.p.set(x, this.base + (Math.sin(phase) * 0.12 - 0.05) * s, Math.cos(phase) * 0.3 * s - 0.4 * s)
      turn(out.q, 0, -0.62 + Math.cos(phase + 0.9) * 0.42, Math.cos(phase) * 0.13)
      out.p.z += c.lift * 0.5 * s
    } else if (this.layout === "arc") {
      const a = k * 0.33
      const r = 2.24 * s
      out.p.set(Math.sin(a) * r * 1.35, this.base, (Math.cos(a) - 1) * r * 0.9)
      turn(out.q, 0, a * 0.92, 0)
      out.p.addScaledVector(v.set(Math.sin(a), 0, Math.cos(a)), c.lift * 0.45 * s)
    } else {
      out.p.set(x, this.base, -far * 0.05 * s)
      turn(out.q, 0, -1.02 + c.lift * 0.5, 0)
      out.p.z += c.lift * 0.5 * s
    }
    out.p.x += c.push * s
    out.s = s * (this.layout === "wave" ? 0.9 : 1) * (this.layout === "arc" ? smooth(5.2, 4.2, far) : smooth(10.4, 9.2, far))
  }

  /** The seven lined up facing the reader, ready to be opened. */
  private presented(i: number, view: View, out: Pose) {
    if (view.tall) {
      const a = Math.PI / 2 - (i / COUNT) * TAU
      const s = Math.min(0.78, view.half * 0.52)
      out.p.set(Math.cos(a) * (view.half - W * s * 0.52), view.y(view.stage * 0.46) + Math.sin(a) * 1.55, Math.sin(a) * -0.5)
      turn(out.q, 0, 0.2, 0)
      out.s = s
    } else {
      const pitch = Math.min(1.9, (view.half * 2 - 0.5) / COUNT)
      out.p.set((i - (COUNT - 1) / 2) * pitch, 0.1 + Math.sin(i * 1.7) * 0.12, 0.2)
      turn(out.q, 0, 0.16, 0)
      out.s = (pitch * 0.9) / W
    }
  }

  /** A disc's place on the rolling tour: it turns exactly as far as it travels. */
  private rolling(i: number, score: WorkScore, out: Pose) {
    const { r, x, y, step } = this.stage
    const d = i - (score.exit > 0 ? COUNT - 1 + easeInOut(clamp(score.exit * 1.15)) : dwell(score.station))
    const near = clamp(Math.abs(d))
    const bend = Math.sin((near * Math.PI) / 2) ** 2
    out.p.set(x + d * step, y, d > 0 ? -2.6 * bend : 2.4 * bend)
    turn(out.q, 0, Math.sin(near * Math.PI) * 0.62, 0)
    out.q.multiply(q.setFromAxisAngle(Z, (-d * step) / r))
    out.s = r / DISC
    return d
  }

  /** The opened case on a project's own page. */
  private shown(view: View, open: number, out: Pose) {
    const wide = view.tall ? view.half * 1.8 : view.half * 1.19
    const high = view.tall ? 1.6 : 2.7
    const s = Math.min(wide / (W * 2.12), high / H)
    out.p.set(view.tall ? 0 : -view.half * 0.315, (view.tall ? view.y(view.stage * 0.31) : 0.04) - this.sunk * high * 0.45, 0)
    turn(out.q, this.orbit.pitch - this.sunk * 1.15, this.orbit.yaw, 0)
    // Keep the middle of case and lid together on the spot it turns about.
    const a = open * OPEN
    v.set((W * (Math.cos(a) - 1)) / 4, 0, (W * Math.sin(a)) / 4).applyQuaternion(out.q)
    out.p.addScaledVector(v, -s)
    out.s = s * (1 - this.sunk * 0.98)
  }

  /** Returns whether anything is still moving. */
  update(dt: number, view: View, score: WorkScore, lamp: THREE.Vector2, away: boolean) {
    const home = this.mode.kind === "home"
    const waiting = home && this.waiting
    if (!waiting) this.clock += dt
    const u = home ? score.unbox : 0
    if (home && u <= 0 && this.touring) this.touring = false
    if (home && u > 0 && !this.touring) {
      this.pickTour()
    }
    if (home && u <= 0 && !this.dragging && !waiting) {
      this.offset += this.glide * dt
      this.glide *= Math.exp(-2.4 * dt)
      if (this.hover === null && this.clock > 2.4) this.offset += dt * 0.15
    } else this.glide = 0
    if (!home && !this.dragging) {
      this.orbit.yaw += this.orbit.vy * dt
      this.orbit.pitch = clamp(this.orbit.pitch + this.orbit.vp * dt, -0.9, 0.9)
      const slow = Math.exp(-3 * dt)
      this.orbit.vy *= slow
      this.orbit.vp *= slow
    }

    let busy = home ? score.exit < 1 && !away : this.out || Math.abs(this.orbit.vy) + Math.abs(this.orbit.vp) > 0.002
    const hoverSlot = this.hover === null ? 0 : this.slot(this.hover)
    this.outside = view.half + 3

    this.cases.forEach((c, j) => {
      const mine = !home && j === this.chosen
      const lifted = home && u <= 0.001 && this.hover === j
      c.lift = damp(c.lift, lifted ? 1 : 0, 10, dt)
      const gap = this.slot(j) - hoverSlot
      const shove =
        home && this.hover !== null && u <= 0.001 && gap !== 0
          ? (Math.sign(gap) * (this.layout === "shelf" ? 0.36 : 0.2)) / (1 + Math.max(0, Math.abs(gap) - 1) * 0.9)
          : 0
      c.push = damp(c.push, shove, 9, dt)

      const i = this.tour.indexOf(j)
      let lidTarget = 0
      let hidden = false

      if (waiting) {
        this.below(j, target)
        hidden = !c.move.flying
      } else if (home) {
        this.shelved(j, target)
        if (u > 0) {
          if (i >= 0) {
            const turnOut = easeInOut(clamp((u - i * 0.012) / 0.36))
            this.presented(this.rank[i], view, other)
            mixPose(target, target, other, turnOut)
            target.p.z += Math.sin(turnOut * Math.PI) * 0.9
            lidTarget = smooth(0.3 + i * 0.03, 0.56 + i * 0.03, u) * 0.66
            const drop = easeIn(clamp((u - 0.66 - i * 0.02) / 0.22))
            target.p.y -= drop * 7.5
            target.p.z -= drop * 2
            target.q.multiply(turn(q, drop * 1.6, drop * -0.8, 0))
            hidden = drop >= 1 && !c.move.flying
          } else {
            const aside = easeIn(clamp(u / 0.42))
            target.p.x += (Math.sign(this.slot(j)) || 1) * aside * 11
            hidden = aside >= 1 && !c.move.flying
          }
        }
      } else if (mine) {
        this.shown(view, c.open, target)
        lidTarget = c.move.progress > 0.52 ? 1 : c.open > 0.4 ? c.open : 0
      } else {
        target.p.copy(c.out)
        turn(target.q, 0.4, 1.2 + j, 0.3)
        target.s = this.scale
        hidden = !c.move.flying
      }

      // A lid never shuts on a disc that is still on its way back in.
      if (c.discMove.flying && c.discMove.progress < 0.6) lidTarget = Math.max(lidTarget, Math.min(c.open, 1))
      // The lid is a sprung hinge: it swings a touch past open and settles.
      const pull = (lidTarget - c.open) * 46 - c.swing * 10.5
      c.swing += pull * dt
      c.open = clamp(c.open + c.swing * dt, 0, 1.02)
      if (c.open === 0 && c.swing < 0) c.swing = 0
      if (Math.abs(c.swing) > 0.002 || c.move.flying || c.discMove.flying) busy = true

      const pose = c.move.update(target, dt)

      // The disc rides in its tray unless it is on tour or being looked at.
      if (lifted) c.spin -= dt * 2.4 * c.lift
      else if (mine && this.out) c.spin -= dt * 0.5
      else c.spin = damp(wrap(c.spin, TAU), 0, 5, dt)
      if (c.dropAt >= 0) {
        const t = this.clock - c.dropAt
        c.above = t <= 0 ? 1 : 1 - Math.min(1, (t / 0.3) ** 2)
        if (t > 0.3) c.dropAt = -1
        busy = true
      }
      discTarget.p.set(DISC_X, c.above * 1.3, REST + 0.021).multiplyScalar(pose.s).applyQuaternion(pose.q).add(pose.p)
      discTarget.q.copy(pose.q).multiply(q.setFromAxisAngle(Z, c.spin))
      discTarget.s = pose.s
      let onTrack = false
      if (home && u > 0 && i >= 0) {
        const leave = clamp((u - 0.5 - i * 0.03) / 0.32)
        if (leave > 0) {
          this.rolling(i, score, free)
          const e = easeInOut(leave)
          mixPose(discTarget, discTarget, free, e)
          const loop = Math.sin(leave * Math.PI)
          discTarget.p.z += loop * 2.1
          discTarget.p.y += loop * (0.5 - i * 0.05)
          if (leave < 1) discTarget.q.multiply(turn(q, e * TAU, 0, 0))
          onTrack = leave >= 1
          if (onTrack) {
            // Resting discs lean a little towards the lamp.
            const still = 1 - clamp(Math.abs(i - (score.station + score.exit)) * 3)
            discTarget.q.premultiply(turn(q, -lamp.y * 0.09 * still, lamp.x * 0.16 * still, 0))
          }
        }
      }
      if (mine && this.out) {
        discTarget.p.copy(target.p).add(v.set(view.tall ? 0.1 : 0, 0.02, 1.3))
        discTarget.q.copy(turn(q, this.orbit.pitch, this.orbit.yaw - 0.42, 0)).multiply(FLIP)
        discTarget.q.multiply(q.setFromAxisAngle(Z, c.spin))
        discTarget.s = target.s * 1.06
      }
      if (waiting) this.afar(j, discTarget)
      const held = c.discMove.update(discTarget, dt)

      const off = Math.abs(pose.p.x) > this.outside + 4 || pose.s < 0.02 || (mine && this.sunk >= 1)
      c.root.visible = !hidden && !off && !away
      if (c.root.visible) {
        applyPose(c.root, pose)
        c.lid.rotation.y = -c.open * OPEN
        c.insert.visible = c.open > 0.3 && this.mode.kind !== "missing"
      }
      const gone = Math.abs(held.p.x) > view.half * (1 + Math.max(0, -held.p.z) / DISTANCE) + held.s * DISC + 0.4
      c.disc.visible = !away && !gone && held.s > 0.02 && !(waiting && !c.discMove.flying) && (onTrack || c.discMove.flying || (home && u > 0 && i >= 0) || c.root.visible)
      if (this.mode.kind === "missing" && mine) c.disc.visible = false
      if (c.disc.visible) applyPose(c.disc, held, DISC)
    })
    return busy
  }

  /** Swap the disc between its tray and the reader's hand, turned over to show the metal. */
  takeOut() {
    this.out = !this.out
    this.cases[this.chosen].discMove.start({ seconds: 0.95, arc: [0, 0.25, 0.7] })
  }
  /** The case being looked at, for shadows and pointer tests. */
  get subject() {
    return this.cases[this.chosen]
  }
  /** The case has landed on its project's page and its lid is up. */
  get opened() {
    const c = this.subject
    return this.mode.kind === "project" && !c.move.flying && c.open > 0.9
  }
  discOf(project: number) {
    return this.cases[this.tour[project]].disc
  }

  shadows(s: Shadows, score: WorkScore, view: View) {
    if (this.mode.kind !== "home") {
      const c = this.subject
      // On a phone the case hangs level with the eye, where the floor under it would only be a line.
      if (!c.root.visible || view.tall) return
      const at = c.move.pose
      const wide = at.s * (0.8 + c.open * 0.75)
      s.floor(at.p.x - c.open * at.s * 0.35, -2.25, at.p.z - 0.4, wide * 1.3, 1.7, 0.42 * smooth(0.35, 0.9, c.move.progress) * (1 - this.sunk))
      return
    }
    const u = score.unbox
    const stand = 1 - smooth(0, 0.22, u)
    if (stand > 0) {
      for (const c of this.cases) {
        if (!c.root.visible || Math.abs(c.root.position.x) > view.half + 1.5) continue
        const p = c.move.pose
        const up = Math.max(0, p.p.y - this.base) / p.s
        const settled = clamp(1 - Math.abs(p.p.y - this.base) / 1.5)
        const side = Math.abs(v.set(1, 0, 0).applyQuaternion(p.q).x)
        s.floor(p.p.x, this.floor, p.p.z + 0.12, p.s * (0.26 + side * 0.62 + up), p.s * (0.95 - side * 0.5), (0.4 - up * 0.6) * stand * settled)
      }
    }
    if (u > 0.6) {
      const { r, y } = this.stage
      for (const j of this.tour) {
        const c = this.cases[j]
        if (!c.disc.visible) continue
        const p = c.disc.position
        const near = clamp(1 - Math.abs(p.y - y) / 1.2) * smooth(0.6, 0.9, u) * clamp(c.disc.scale.x / r)
        s.floor(p.x, y - r, p.z - 0.1, r * 1.05, 0.95, 0.4 * near)
        s.floor(p.x, y - r + 0.01, p.z, r * 0.34, 0.17, 0.62 * near)
      }
    }
  }

  /** Thicker than a case, so one seen edge-on is still easy to point at. */
  private box = new THREE.Box3(new THREE.Vector3(-W / 2, -H / 2, -0.24), new THREE.Vector3(W / 2, H / 2, 0.24))
  private spread = new THREE.Box3(new THREE.Vector3(-W * 1.5, -H / 2, -0.24), new THREE.Vector3(W / 2, H / 2, 0.24))
  private local = new THREE.Ray()
  private inverse = new THREE.Matrix4()
  private hit = new THREE.Vector3()
  /** Front-most case under a ray. */
  pick(ray: THREE.Ray): number | null {
    let best: number | null = null
    let depth = Infinity
    this.cases.forEach((c, j) => {
      if (!c.root.visible) return
      this.inverse.copy(c.root.matrixWorld).invert()
      this.local.copy(ray).applyMatrix4(this.inverse)
      if (!this.local.intersectBox(c.open > 0.5 ? this.spread : this.box, this.hit)) return
      // Nearest to the middle of a case wins where their targets overlap.
      const d = this.hit.applyMatrix4(c.root.matrixWorld).distanceTo(ray.origin) + ray.distanceToPoint(c.root.position) * 0.8
      if (d < depth) {
        depth = d
        best = j
      }
    })
    return best
  }
  /** Whether a ray passes through a disc. */
  hits(disc: THREE.Mesh, ray: THREE.Ray) {
    if (!disc.visible) return false
    this.inverse.copy(disc.matrixWorld).invert()
    this.local.copy(ray).applyMatrix4(this.inverse)
    const t = -this.local.origin.z / this.local.direction.z
    if (!(t > 0)) return false
    this.local.at(t, this.hit)
    return Math.hypot(this.hit.x, this.hit.y) < 1.02
  }
}
