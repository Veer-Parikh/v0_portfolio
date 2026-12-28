import * as THREE from "three"
import { at, EDGE, halfOf, slant, words, type Letter, type Stroke } from "../lettering"
import { HOME } from "../rooms"
import type { Theme } from "../theme"
import type { Shadows } from "./ground"
import { DISTANCE, TALL, type Flight, type View } from "./kit"
import { grooved } from "./materials"
import { chance, clamp, easeInOut, easeOutBack, smooth } from "./math"
import type { Sweep } from "./sweep"

/*
 * Veer's name, standing behind the shelf. The page has already drawn it flat, so the letters start
 * out as that drawing and turn solid. When the first disc drops into its case, light runs along
 * their grooves, as it does again whenever the room's lights are turned on or off. They are real
 * enough to be knocked: discs flying in rock the letters they pass, and so does the pointer.
 * Scrolling lays them down.
 */

const DEEP = 0.11
const BEVEL = 0.01
/** Where the front of the letters stands. */
export const BACK = -1.65
/** Most a turn bends between one slice of a stroke and the next. */
const FINE = 0.08
/** Letter heights a second. */
const LIGHT = 5.4
/** Room for a word space when light passes from one word to the next. */
const SPACE = 0.3

/**
 * The shelf fills most of the gap it is given, and stands a little above the bottom of it. This is
 * how high that gap has to go for the tops of the cases to just hide the letters' feet.
 */
export const gapUnder = (feet: number, bottom: number) => bottom + (feet + 0.03 - bottom - 0.09) / 0.86

// ---------- Solid letters --------------------------------------------------------------

type Solid = Record<"position" | "normal" | "along" | "track" | "index", number[]>

/**
 * A stroke cut across: strips from one corner to the next, all the way round. Each has its two ends
 * (how far to the left, and how far forward), the way it faces, and the grooves it carries if any.
 */
function profile(s: Stroke) {
  const [w, b, e, k] = [halfOf(s), BEVEL, EDGE, Math.SQRT1_2]
  const n = s.grooves
  return [
    [-w, b - DEEP, -w, -b, -1, 0],
    [-w, -b, b - w, 0, -k, k],
    [b - w, 0, e - w, 0, 0, 1],
    [e - w, 0, w - e, 0, 0, 1, 0, n],
    [w - e, 0, w - b, 0, 0, 1],
    [w - b, 0, w, -b, k, k],
    [w, -b, w, b - DEEP, 1, 0],
    [w, b - DEEP, w - b, -DEEP, k, -k],
    [w - b, -DEEP, w - e, -DEEP, 0, -1],
    [w - e, -DEEP, e - w, -DEEP, 0, -1, n, 0],
    [e - w, -DEEP, b - w, -DEEP, 0, -1],
    [b - w, -DEEP, -w, b - DEEP, -k, -k],
  ]
}

function add(out: Solid, s: Stroke, [ox, oy]: [number, number], lead: number) {
  const strips = profile(s)
  const base = out.position.length / 3
  const total = s.steps.reduce((sum, p) => sum + p.length, 0)
  const put = (x: number, y: number, z: number, normal: number[], along: number[], track: number[]) => {
    out.position.push(x + ox, y + oy, z)
    out.normal.push(...normal)
    out.along.push(...along)
    out.track.push(...track)
  }

  // Slices along the stroke. Straight runs need only their ends.
  const slices: { step: Stroke["steps"][number]; along: number; before: number }[] = []
  let before = 0
  s.steps.forEach((step, i) => {
    const parts = step.radius ? Math.ceil(step.length / Math.abs(step.radius) / FINE) : 1
    for (let k = i ? 1 : 0; k <= parts; k++) slices.push({ step, along: (step.length * k) / parts, before })
    before += step.length
  })
  const last = slices.length - 1
  /** How much further along a line `off` to the left goes to meet the end's cut. */
  const cut = (i: number, off: number) => (s.closed ? 0 : slant(at(slices[i].step, slices[i].along).angle, off))
  slices.forEach(({ step, along, before }, i) => {
    for (const [a, za, b, zb, side, front, ka = -1, kb = -1] of strips)
      for (const [off, z, k] of [[a, za, ka], [b, zb, kb]]) {
        const extra = i === 0 || i === last ? cut(i, off) : 0
        const p = at(step, along + extra, off)
        const [c, sn] = [Math.cos(p.angle), Math.sin(p.angle)]
        const run = before + along + extra
        const ends = s.closed ? [9, 9] : [run - cut(0, off), total + cut(last, off) - run]
        put(p.x, p.y, z, [-sn * side, c * side, front], [c, sn], [k, ...ends, run + lead])
      }
    if (i === last) return
    const wide = strips.length * 2
    for (let q = base + i * wide; q < base + (i + 1) * wide; q += 2) out.index.push(q, q + wide, q + 1, q + 1, q + wide, q + wide + 1)
  })
  if (s.closed) return

  // The cut ends.
  for (const [i, way] of [[0, -1], [last, 1]]) {
    const { step, along } = slices[i]
    const { angle } = at(step, along)
    const [c, sn] = [Math.cos(angle), Math.sin(angle)]
    const normal = Math.abs(sn) >= Math.abs(c) ? [0, Math.sign(sn) * way, 0] : [Math.sign(c) * way, 0, 0]
    const first = out.position.length / 3
    for (const [off, z] of strips) {
      const p = at(step, along + cut(i, off), off)
      put(p.x, p.y, z, normal, [c, sn], [-1, 9, 9, (i && total) + lead])
    }
    for (let j = first + 1; j < first + strips.length - 1; j++) out.index.push(first, way < 0 ? j : j + 1, way < 0 ? j + 1 : j)
  }
}

function geometry(parts: { stroke: Stroke; at?: [number, number]; lead?: number }[]) {
  const out: Solid = { position: [], normal: [], along: [], track: [], index: [] }
  for (const p of parts) add(out, p.stroke, p.at ?? [0, 0], p.lead ?? 0)
  const g = new THREE.BufferGeometry()
  const set = (name: string, data: number[], size: number) => g.setAttribute(name, new THREE.Float32BufferAttribute(data, size))
  set("position", out.position, 3)
  set("normal", out.normal, 3)
  set("aAlong", out.along, 2)
  // Which groove, how far from each end, and how far the light has come by here.
  set("aTrack", out.track, 4)
  g.setIndex(out.index)
  return g
}
/** A letter with real depth, as wide and as tall as the one on the page. */
export function solid(l: Letter) {
  const strokes = l.strokes.map((stroke) => ({ stroke }))
  return geometry(l.dot ? [...strokes, { stroke: l.dot.stroke, at: [l.dot.x, l.dot.y] }] : strokes)
}

// ---------- The name -------------------------------------------------------------------

/** Where the page has drawn a word, in CSS pixels. Its height is that of a capital letter. */
export type Box = { left: number; bottom: number; height: number }
/** What the opening has the name do. */
export type Part = {
  /** It is alone in the room, on the title, rather than behind the shelf. */
  title: boolean
  /** How far its letters have been laid down. */
  fall: number
  /** Everything to the left of here has crumbled away. */
  crumbled: number
  /** No light has run along its grooves yet, and none does. */
  dark: boolean
  /** Hold still: something is about to go through the dot of the i. */
  calm: boolean
}
const NONE: Part = { title: false, fall: 0, crumbled: -1e3, dark: false, calm: false }
type Now = {
  unbox: number
  /** The home page is on show. */
  home: boolean
  /** Where the pointer is, each way from -1 to 1, or null when it has been left alone. */
  pointer: THREE.Vector2 | null
  cases: readonly { discMove: Flight }[]
  /** The room's lights, and the change from on to off while it crosses the screen. */
  lights: Sweep<Theme>
  part?: Part
}
type Spring = { at: number; speed: number }
type Standing = {
  mesh: THREE.Mesh
  dot: THREE.Mesh | null
  word: number
  wide: number
  /** 0 for the first letter of the name, 1 for the last. */
  order: number
  /** How far the light runs before it gets here, and whether it has. */
  start: number
  struck: boolean
  /** Forwards, round, and the dot's own turn. */
  lean: Spring
  twist: Spring
  spin: Spring
}
const still = (): Spring => ({ at: 0, speed: 0 })
/** Pulled back upright, and losing a little each time it rocks. */
function rock(s: Spring, dt: number) {
  s.speed += (-s.at * 95 - s.speed * 6.2) * dt
  s.at += s.speed * dt
  return Math.abs(s.at) + Math.abs(s.speed) > 0.002
}

export class Nameplate {
  readonly group = new THREE.Group()
  private material = grooved(HOME)
  private letters: Standing[] = []
  /** Seconds the name has been on show. */
  private seen = 0
  /** How far light has run with the room's lights on and off, and how far it has to go until even its glow has died away. */
  private run = { light: 0, dark: 0 }
  private far = 0
  private lights: Theme | null = null
  /** 1 when a project's page has sent the name off. Not known until the first frame. */
  private away: number | null = null
  /** In an opening: how far up the letters are, and from where on the name has not crumbled yet. */
  private there: { up: number; from: number } | null = null
  /** Which side of the letters each disc was on. */
  private was: number[] = []
  private pointer: { x: number; y: number } | null = null
  /** Where each word stands, and how big it is: behind the shelf, and on the title. */
  private places: Record<"shelf" | "title", { x: number; y: number; size: number }[]> = { shelf: [], title: [] }
  private on: "shelf" | "title" = "shelf"

  constructor() {
    const count = words.reduce((n, w) => n + w.letters.length, 0)
    let start = 0
    words.forEach((w, word) => {
      const group = new THREE.Group()
      this.group.add(group)
      for (const l of w.letters) {
        const lead = start + l.x + 0.1
        const middle: [number, number] = [-l.wide / 2, 0]
        const mesh = new THREE.Mesh(
          geometry(l.strokes.map((stroke, i) => ({ stroke, at: middle, lead: lead + i * 0.4 }))),
          this.material,
        )
        mesh.position.x = l.x + l.wide / 2
        let dot: THREE.Mesh | null = null
        if (l.dot) {
          dot = new THREE.Mesh(geometry([{ stroke: l.dot.stroke, lead: lead + l.dot.y }]).translate(0, 0, DEEP / 2), this.material)
          dot.position.set(l.dot.x - l.wide / 2, l.dot.y, -DEEP / 2)
          mesh.add(dot)
        }
        group.add(mesh)
        this.letters.push({ mesh, dot, word, wide: l.wide, order: this.letters.length / (count - 1), start: lead, struck: false, lean: still(), twist: still(), spin: still() })
        for (const s of l.strokes) this.far = Math.max(this.far, lead + 0.4 + s.steps.reduce((sum, p) => sum + p.length, 0))
      }
      start += w.wide + SPACE
    })
    this.far += 2.5
  }

  /** Stand each word exactly where the page has drawn it, behind the shelf and on the title. */
  fit(view: View, shelf: Box[], title = shelf) {
    const near = DISTANCE / (DISTANCE - BACK)
    const place = ({ left, bottom, height }: Box) => ({ x: view.x(left) / near, y: view.y(bottom) / near, size: height / view.unit / near })
    this.places = { shelf: shelf.map(place), title: title.map(place) }
    this.stand()
  }
  private stand() {
    this.places[this.on].forEach(({ x, y, size }, i) => {
      const word = this.group.children[i]
      word.position.set(x, y, BACK)
      word.scale.setScalar(size)
    })
  }
  /** The letters on the title, for what they turn into. */
  get title() {
    return this.places.title
  }
  /** The middle of the hole in the dot of the i on the title, and its radius. */
  get hole() {
    for (const [i, w] of words.entries())
      for (const { x, dot } of w.letters) {
        const at = this.places.title[i]
        if (dot && at) return { x: at.x + (x + dot.x) * at.size, y: at.y + dot.y * at.size, r: (dot.stroke.steps[0].radius - halfOf(dot.stroke)) * at.size }
      }
    return { x: 0, y: 0, r: 0.03 }
  }

  /** Returns whether anything is still moving. */
  update(dt: number, view: View, { unbox, home, pointer, cases, lights, part = NONE }: Now) {
    const on = part.title ? "title" : "shelf"
    if (on !== this.on) {
      this.on = on
      this.stand()
    }
    const away = (this.away = this.away === null ? (home ? 0 : 1) : clamp(this.away + (home ? -dt / 0.9 : dt / 0.6)))
    const down = Math.max(smooth(0.02, 0.4, unbox), easeInOut(away), part.fall)
    this.group.visible = down < 1 && part.crumbled < view.half * 1.5
    const shown = home && down < 0.5 && !part.dark
    if (part.dark && this.run.light + this.run.dark > 0) {
      this.run = { light: 0, dark: 0 }
      for (const l of this.letters) l.struck = false
    }
    const { under, over, spread } = lights
    if (over !== this.lights) {
      this.lights = over
      // Wherever this change has been, the grooves are dark until light runs along them again.
      if (over !== under) this.run[over] = 0
      for (const l of this.letters) l.struck = this.run[over] > l.start
    }
    if (shown) {
      this.seen += dt
      const running = spread > 0.9 ? over : under
      if (!cases.every((c) => c.discMove.flying)) this.run[running] = Math.min(this.far, this.run[running] + dt * LIGHT)
    }
    const run = this.run[over]
    this.material.uniforms.uSolid.value = smooth(0, 0.5, this.seen)
    this.material.uniforms.uRun.value.set(this.run.light, this.run.dark)
    this.material.uniforms.uCrumbled.value = part.crumbled
    this.there = part === NONE ? null : { up: 1 - part.fall, from: part.crumbled }

    const standing = down < 0.1
    this.pushed(cases, standing)
    this.brushed(dt, view, standing && !part.calm ? pointer : null)
    let busy = away !== (home ? 0 : 1) || (shown && run < this.far)
    if (!this.group.visible) return busy

    for (const l of this.letters) {
      if (run > l.start && !l.struck) {
        l.struck = true
        this.knock(l, 0.9, 0)
        l.spin.speed += 20
      }
      if (rock(l.lean, dt)) busy = true
      if (rock(l.twist, dt)) busy = true
      // The first to fall is the one nearest the discs coming out, and it is the last to get up.
      const t = clamp((down - (1 - l.order) * 0.55 - chance(l.start) * 0.08) / 0.37)
      const fall = t * t * (3 - 2 * t)
      const seed = l.order * 9
      l.mesh.rotation.set(l.lean.at - fall * 1.52, l.twist.at + fall * (chance(seed + 5) - 0.5) * 0.9, fall * (chance(seed + 9) - 0.5) * 0.5, "YXZ")
      l.mesh.scale.z = 0.03 + 0.97 * easeOutBack(clamp((this.seen - l.order * 0.35) / 0.5))
      l.mesh.visible = t < 0.997
      if (l.dot) {
        // Turns like a coin, and comes to rest with either face to the front.
        const [pull, drag] = part.calm ? [160, 16] : [30, 3]
        l.spin.speed += (-Math.sin(l.spin.at * 2) * pull - l.spin.speed * drag) * dt
        l.spin.at += l.spin.speed * dt
        l.dot.rotation.y = l.spin.at
        if (Math.abs(l.spin.speed) + Math.abs(Math.sin(l.spin.at)) > 0.02) busy = true
      }
    }
    return busy
  }

  /** How far to the right of a letter's middle this point of the room is, and how nearly over the letter: 1 if it is, 0 from `reach` letter heights away. */
  private over(l: Standing, x: number, y: number, reach: number) {
    const { position: p, scale } = this.group.children[l.word]
    const size = scale.x
    const side = x - p.x - l.mesh.position.x * size
    const beside = Math.abs(side) / size - l.wide / 2
    const above = Math.max(p.y - y, y - p.y - size) / size
    return { side, near: clamp(1 - beside / reach) * clamp(1 - above / reach) }
  }
  /** Set a letter rocking away from the reader, and turning. */
  private knock(l: Standing, back: number, round: number) {
    l.lean.speed = clamp(l.lean.speed - back, -5, 5)
    l.twist.speed = clamp(l.twist.speed + round, -5, 5)
    l.spin.speed += round * 3.5
  }

  /** A disc flying in through the name knocks the letters it passes. */
  private pushed(cases: Now["cases"], standing: boolean) {
    cases.forEach(({ discMove: { pose, flying } }, j) => {
      const { x, y, z } = pose.p
      const through = flying && this.was[j] < BACK && z >= BACK
      this.was[j] = z
      if (!through || !standing) return
      for (const l of this.letters) {
        const { side, near } = this.over(l, x, y, 0.4)
        if (near) this.knock(l, near * -4.5, near * Math.sign(side) * 2)
      }
    })
  }
  /** So does the pointer, if it goes by quickly. */
  private brushed(dt: number, view: View, pointer: THREE.Vector2 | null) {
    const from = this.pointer
    const depth = DISTANCE / (DISTANCE - BACK)
    const to = pointer && { x: (pointer.x * view.half) / depth, y: (pointer.y * TALL) / 2 / depth }
    this.pointer = to
    if (!from || !to) return
    const [dx, dy] = [to.x - from.x, to.y - from.y]
    const way = Math.hypot(dx, dy)
    const force = smooth(2, 9, way / Math.max(dt, 0.004)) * way
    if (!force) return
    // It can cross a whole letter from one frame to the next, so feel for them all along its way.
    const steps = Math.ceil(way / 0.12)
    for (let i = 1; i <= steps; i++)
      for (const l of this.letters) {
        const { near } = this.over(l, from.x + (dx * i) / steps, from.y + (dy * i) / steps, 0.1)
        if (near) this.knock(l, (near * force * 3.4) / steps, (near * force * Math.sign(dx) * 2.6) / steps)
      }
  }
  /** Knock the letter that this line from the eye meets. */
  tap({ origin: o, direction: d }: THREE.Ray) {
    const t = (BACK - o.z) / d.z
    for (const l of this.letters) {
      const { side, near } = this.over(l, o.x + d.x * t, o.y + d.y * t, 0.02)
      if (near) this.knock(l, 3.2, Math.sign(side) * 2.4)
    }
  }

  shadows(s: Shadows, view: View) {
    if (!this.group.visible) return
    words.forEach((w, i) => {
      const { position: p, scale } = this.group.children[i]
      const wide = w.wide * scale.x
      // How deep the shadow looks, in pixels. With the floor level with the eye it is only a line.
      const deep = Math.abs(view.py(p.y, p.z - 0.8) - view.py(p.y, p.z + 0.6))
      const strength = 0.26 * smooth(3, 12, deep) * (1 - (this.away ?? 0))
      // In an opening, only what is standing there has one.
      const { up, from } = this.there ?? { up: 1, from: p.x }
      const left = clamp(from, p.x, p.x + wide)
      const some = strength * smooth(0.35, 1, up)
      if (some && left < p.x + wide) s.floor((left + p.x + wide) / 2, p.y - 0.01, p.z - 0.1, (p.x + wide - left) * 0.6, 0.7, some)
    })
  }
}
