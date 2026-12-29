import { mix, smooth } from "../math"

/*
 * The plan of the night city: every wall, roof and window front of it as plain numbers, so that it can be
 * checked without a graphics card. It stands on a disc 10 across from the middle to the edge. The tracks of
 * the disc are its roads.
 */

export const EDGE = 10
export const HOLE = 1.5
export const ROADS = [2.62, 4.62, 8.62] as const
/** How far from the middle the places stand, and how many there are. */
export const RING = 6.6
export const PLACES = 8
/** The one in the middle of them all, which stands in the hole of the disc: MCX. */
export const CENTRE = PLACES
export const angleOf = (i: number) => (i / PLACES) * Math.PI * 2

/** What a surface has on it. The numbers are what the shader goes by. */
export const KIND = { plain: 0, windows: 1, code: 2, barcode: 3, floors: 4, clock: 5, land: 6, river: 7, page: 8, lock: 9, lamp: 10, glass: 11, fascia: 12, sign: 13, plaza: 14 } as const

type Tint = readonly [number, number, number]
type Box = {
  x?: number
  y?: number
  z?: number
  w: number
  h: number
  d: number
  /** What is on its four sides, and on the front alone. */
  kind?: number
  front?: number
  tint?: Tint
  /** How much narrower it is at the top, each way: 1 makes a ridge. */
  taper?: readonly [number, number]
  yaw?: number
}

const STONE: Tint = [0.5, 0.54, 0.64]
const DARK: Tint = [0.3, 0.33, 0.42]
const ROOF: Tint = [0.36, 0.38, 0.5]
const WARM: Tint = [1, 0.78, 0.5]

const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export class Model {
  readonly position: number[] = []
  readonly normal: number[] = []
  /** Where on its wall this is, and how large the wall is. */
  readonly wall: number[] = []
  readonly tint: number[] = []
  /** Kind, place, a number of its own, and how high the thing it belongs to is. */
  readonly info: number[] = []
  readonly index: number[] = []
  /** Where in `index` the one in the middle begins. */
  last = 0
  private place = 0
  private turn = 0
  private out = 0
  private side = 0
  private top = 1
  private seed = 0

  /** Everything after this stands here: turned to face away from the middle, for this place, and rising together. */
  at(turn: number, out: number, place: number, top: number, side = 0) {
    Object.assign(this, { turn, out, place, top, side })
    this.seed = (this.seed + 0.6180339) % 1
    return this
  }
  private put(x: number, y: number, z: number, n: Tint, wall: readonly [number, number, number, number], kind: number, tint: Tint) {
    const [c, s] = [Math.cos(this.turn), Math.sin(this.turn)]
    const [a, b] = [x + this.side, z + this.out]
    this.position.push(a * c + b * s, y, b * c - a * s)
    this.normal.push(n[0] * c + n[2] * s, n[1], n[2] * c - n[0] * s)
    this.wall.push(...wall)
    this.tint.push(...tint)
    this.info.push(kind, this.place, this.seed, this.top)
    return this.position.length / 3 - 1
  }

  box({ x = 0, y = 0, z = 0, w, h, d, kind = KIND.plain, front = kind, tint = STONE, taper = [0, 0], yaw = 0 }: Box) {
    this.seed = (this.seed + 0.6180339) % 1
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)]
    // Bottom and top corners, going round from the front left.
    const corner = (i: number, up: boolean): Tint => {
      const a = (i === 1 || i === 2 ? 0.5 : -0.5) * w * (up ? 1 - taper[0] : 1)
      const b = (i < 2 ? 0.5 : -0.5) * d * (up ? 1 - taper[1] : 1)
      return [x + a * c + b * s, y + (up ? h : 0), z + b * c - a * s]
    }
    const face = (p: Tint[], kind: number, wide: number, high: number) => {
      const [u, v] = [p[1].map((k, i) => k - p[0][i]), p[2].map((k, i) => k - p[1][i])]
      // One edge of a roof can have no length at all.
      const e = Math.hypot(u[0], u[1], u[2]) > 1e-6 ? u : p[2].map((k, i) => k - p[3][i])
      const n = [e[1] * v[2] - e[2] * v[1], e[2] * v[0] - e[0] * v[2], e[0] * v[1] - e[1] * v[0]]
      const long = Math.hypot(n[0], n[1], n[2]) || 1
      const normal: Tint = [n[0] / long, n[1] / long, n[2] / long]
      const at = [[0, 0], [wide, 0], [wide, high], [0, high]]
      const first = p.map((q, i) => this.put(q[0], q[1], q[2], normal, [at[i][0], at[i][1], wide, high], kind, tint))[0]
      this.index.push(first, first + 1, first + 2, first, first + 2, first + 3)
    }
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      face([corner(i, false), corner(j, false), corner(j, true), corner(i, true)], i === 0 ? front : kind, i % 2 ? d : w, h)
    }
    if (taper[0] < 1 && taper[1] < 1) face([corner(0, true), corner(1, true), corner(2, true), corner(3, true)], KIND.plain, w * (1 - taper[0]), d * (1 - taper[1]))
    // The mirror sees the underside of whatever is off the ground.
    if (y > 0.02) face([corner(3, false), corner(2, false), corner(1, false), corner(0, false)], KIND.plain, w, d)
    return this
  }

  /** A curved surface: `at` gives a point for every `u` and `v` from 0 to 1. */
  sheet(nu: number, nv: number, at: (u: number, v: number) => Tint, { kind = KIND.plain, tint = STONE, wide = 1, high = 1 }: { kind?: number; tint?: Tint; wide?: number; high?: number } = {}) {
    this.seed = (this.seed + 0.6180339) % 1
    let first = -1
    const e = 1e-3
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const [u, v] = [i / nu, j / nv]
        const p = at(u, v)
        const [a, b] = [at(Math.min(1, u + e), v), at(Math.max(0, u - e), v)]
        const [c, d] = [at(u, Math.min(1, v + e)), at(u, Math.max(0, v - e))]
        const [du, dv] = [a.map((k, q) => k - b[q]), c.map((k, q) => k - d[q])]
        const n = [du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]]
        const long = Math.hypot(n[0], n[1], n[2]) || 1
        const k = this.put(p[0], p[1], p[2], [n[0] / long, n[1] / long, n[2] / long], [u * wide, v * high, wide, high], kind, tint)
        if (first < 0) first = k
      }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const k = first + j * (nu + 1) + i
        this.index.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1)
      }
    return this
  }
}

/** How high each place reaches, which is where its name goes. */
export const TOPS = [2.75, 2.15, 1.75, 1.05, 2.65, 4.5, 2.65, 3.75] as const

/** A school in the shape of a U, with a clock tower in the middle. */
function school(m: Model) {
  m.box({ z: -0.35, w: 3.1, h: 0.78, d: 0.72, kind: KIND.windows })
  for (const x of [-1.25, 1.25]) m.box({ x, z: 0.5, w: 0.6, h: 0.62, d: 1.0, kind: KIND.windows }).box({ x, y: 0.62, z: 0.5, w: 0.68, h: 0.24, d: 1.08, taper: [1, 0], tint: ROOF })
  m.box({ y: 0.78, z: -0.35, w: 3.2, h: 0.3, d: 0.84, taper: [0.1, 1], tint: ROOF })
  m.box({ z: -0.1, w: 0.86, h: 1.12, d: 0.72, kind: KIND.windows })
  m.box({ z: -0.1, w: 0.58, h: 2.1, d: 0.58 })
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2
    m.box({ x: Math.sin(a) * 0.3, y: 1.52, z: -0.1 + Math.cos(a) * 0.3, w: 0.5, h: 0.5, d: 0.02, yaw: a, front: KIND.clock })
  }
  m.box({ y: 2.1, z: -0.1, w: 0.7, h: 0.55, d: 0.7, taper: [1, 1], tint: ROOF })
}

/** Where the river runs, and how high the land is beside it. */
const river = (z: number) => 0.34 * Math.sin(z * 1.9 + 0.5)
export const land = (x: number, z: number) => {
  const away = Math.abs(x - river(z))
  const ends = smooth(1.72, 1.1, Math.abs(x)) * smooth(1.5, 0.95, Math.abs(z))
  const hills = 0.75 + 0.28 * Math.sin(z * 2.3 + x * 2.1) + 0.24 * Math.sin(x * 3.4 - z * 1.3 + 1)
  return smooth(0.2, 1.25, away) ** 1.25 * hills * ends * 1.35
}
/** A valley with a river through it, some houses on the slopes, and a satellite over it. */
function valley(m: Model) {
  m.sheet(40, 34, (u, v) => {
    const [x, z] = [mix(-1.75, 1.75, u), mix(1.52, -1.52, v)]
    return [x, land(x, z) + 0.012, z]
  }, { kind: KIND.land, tint: [0.42, 0.56, 0.5], wide: 3.5, high: 3.04 })
  m.sheet(4, 34, (u, v) => {
    const z = mix(1.62, -1.62, v)
    return [river(z) + mix(-0.27, 0.27, u), 0.05, z]
  }, { kind: KIND.river, wide: 0.54, high: 3.24 })
  for (const [x, z, yaw] of [[-0.72, 0.72, 0.3], [-0.86, -0.1, -0.2], [0.94, 0.5, 0.5], [0.72, -0.5, 0.1], [1.05, 0.95, -0.3]] as const) {
    const y = land(x, z) - 0.06
    m.box({ x, y, z, w: 0.26, h: 0.24, d: 0.22, yaw, kind: KIND.windows }).box({ x, y: y + 0.24, z, w: 0.3, h: 0.13, d: 0.26, yaw, taper: [0, 1], tint: ROOF })
  }
  m.box({ x: 0.1, y: 1.8, w: 0.2, h: 0.2, d: 0.26, yaw: 0.5, tint: [0.8, 0.82, 0.86] })
  for (const s of [-1, 1]) m.box({ x: 0.1 + s * 0.4 * Math.cos(0.5), y: 1.89, z: -s * 0.4 * Math.sin(0.5), w: 0.5, h: 0.02, d: 0.24, yaw: 0.5, tint: [0.4, 0.55, 0.95] })
  m.box({ x: 0.1, y: 1.72, w: 0.07, h: 0.08, d: 0.07, kind: KIND.lamp })
}

/** A warehouse with a barcode for a front, a roof like a saw, and crates in the yard. */
function warehouse(m: Model) {
  m.box({ z: -0.3, w: 3.1, h: 1.12, d: 1.5, front: KIND.barcode, tint: STONE })
  for (let i = 0; i < 4; i++) m.box({ x: -1.16 + i * 0.775, y: 1.12, z: -0.3, w: 0.76, h: 0.34, d: 1.44, taper: [1, 0], tint: ROOF })
  for (let i = 0; i < 3; i++) m.box({ x: -1.05 + i * 0.7, z: 0.47, w: 0.42, h: 0.3, d: 0.03, kind: KIND.lamp, tint: WARM })
  for (const [x, y, z] of [[1.0, 0, 0.72], [1.28, 0, 0.78], [1.1, 0.22, 0.75], [0.62, 0, 1.0]]) m.box({ x, y, z, w: 0.24, h: 0.21, d: 0.24, yaw: x, tint: [0.72, 0.5, 0.32] })
  m.box({ x: -1.0, y: 0.05, z: 1.0, w: 0.56, h: 0.3, d: 0.26, tint: [0.75, 0.78, 0.82] }).box({ x: -0.62, y: 0.05, z: 1.0, w: 0.17, h: 0.2, d: 0.24, front: KIND.windows, tint: DARK })
}

/** Houses behind one wall, with lamps along it and a gate. */
function estate(m: Model) {
  const wall = { h: 0.3, tint: STONE }
  m.box({ z: -1.2, w: 3.3, d: 0.07, ...wall })
  for (const s of [-1, 1]) {
    m.box({ x: s * 1.62, w: 0.07, d: 2.4, ...wall })
    m.box({ x: s * 1.02, z: 1.2, w: 1.2, d: 0.07, ...wall })
    m.box({ x: s * 0.4, z: 1.2, w: 0.17, h: 0.72, d: 0.17 }).box({ x: s * 0.4, y: 0.72, z: 1.2, w: 0.13, h: 0.13, d: 0.13, kind: KIND.lamp })
    for (const [x, z] of [[1.62, -1.2], [1.62, 0], [1.62, 1.2], [0.8, -1.2]]) m.box({ x: s * x, y: 0.3, z, w: 0.1, h: 0.11, d: 0.1, kind: KIND.lamp })
  }
  m.box({ y: 0.56, z: 1.2, w: 0.66, h: 0.07, d: 0.07, kind: KIND.lamp })
  for (const [x, z, w, h, yaw] of [[-1.0, -0.62, 0.62, 0.52, 0.1], [0, -0.7, 0.7, 0.66, 0], [1.0, -0.6, 0.62, 0.5, -0.1], [-1.02, 0.38, 0.56, 0.44, 0.5], [1.02, 0.4, 0.56, 0.46, -0.5]]) {
    m.box({ x, z, w, h, d: 0.5, yaw, kind: KIND.windows }).box({ x, y: h, z, w: w + 0.08, h: 0.3, d: 0.58, yaw, taper: [0, 1], tint: ROOF })
  }
}

/** A library with a row of columns, under an open book. */
function library(m: Model) {
  m.box({ w: 2.7, h: 0.1, d: 1.8 }).box({ y: 0.1, w: 2.5, h: 0.09, d: 1.6 })
  m.box({ y: 0.19, z: -0.1, w: 2.0, h: 0.95, d: 1.05, kind: KIND.windows })
  for (let i = 0; i < 7; i++) m.box({ x: -1.05 + i * 0.35, y: 0.19, z: 0.62, w: 0.1, h: 0.95, d: 0.1, tint: [0.85, 0.83, 0.78] })
  m.box({ y: 1.14, z: 0.02, w: 2.4, h: 0.12, d: 1.42 })
  // It leans back, as on a stand, so that it can be read from the street. Each half bends up from the spine
  // and falls away to its edge.
  const [sin, cos] = [Math.sin(0.72), Math.cos(0.72)]
  const page = (s: number, lift: number) => (u: number, v: number): Tint => {
    const a = s > 0 ? u : 1 - u
    const bend = lift + Math.sin(a ** 0.66 * Math.PI) * 0.17 + a * 0.12
    return [s * a * 1.42, 1.3 + v * 1.66 * sin + bend * cos, 0.74 - v * 1.66 * cos + bend * sin]
  }
  m.box({ y: 1.26, z: -0.34, w: 0.5, h: 0.74, d: 0.4, taper: [0, 0.7], tint: DARK })
  for (const s of [-1, 1]) {
    m.sheet(12, 4, page(s, 0), { tint: [0.62, 0.34, 0.26], wide: 1.6, high: 1.7 })
    m.sheet(12, 4, page(s, 0.07), { kind: KIND.page, wide: 1.6, high: 1.7 })
  }
}

/** A tower with code for windows. */
function tower(m: Model) {
  m.box({ w: 1.9, h: 0.24, d: 1.7 })
  m.box({ x: -0.18, y: 0.24, w: 1.16, h: 3.62, d: 1.05, kind: KIND.code, tint: DARK })
  m.box({ x: 0.68, y: 0.24, z: 0.12, w: 0.56, h: 2.35, d: 0.85, kind: KIND.code, tint: DARK })
  m.box({ x: -0.18, y: 3.86, w: 0.7, h: 0.18, d: 0.62 }).box({ x: -0.32, y: 4.04, w: 0.035, h: 0.44, d: 0.035 }).box({ x: -0.32, y: 4.45, w: 0.08, h: 0.08, d: 0.08, kind: KIND.lamp })
}

/** A vault in the shape of a padlock. */
function vault(m: Model) {
  m.box({ w: 2.3, h: 0.14, d: 1.5 })
  m.box({ y: 0.14, w: 1.9, h: 1.36, d: 0.95, front: KIND.lock, tint: [0.52, 0.6, 0.62] })
  m.box({ y: 1.5, w: 1.9, h: 0.1, d: 0.95, taper: [0.08, 0.16], tint: [0.6, 0.68, 0.7] })
  const [radius, thick] = [0.56, 0.125]
  for (const s of [-1, 1]) m.box({ x: s * radius, y: 1.58, w: thick * 1.75, h: 0.36, d: thick * 1.75, tint: [0.82, 0.88, 0.9] })
  m.sheet(22, 10, (u, v) => {
    const [a, b] = [Math.PI * u, v * Math.PI * 2]
    const r = radius + Math.cos(b) * thick
    return [-Math.cos(a) * r, 1.92 + Math.sin(a) * r, Math.sin(b) * -thick]
  }, { tint: [0.82, 0.88, 0.9], wide: 2, high: 0.8 })
}

/** The office from Experience, with a floor for every role. */
function office(m: Model) {
  m.box({ w: 2.3, h: 0.1, d: 1.7 })
  m.box({ y: 0.1, w: 1.62, h: 3.3, d: 1.2, kind: KIND.floors, tint: STONE })
  for (let i = 0; i <= 6; i++) m.box({ y: 0.06 + i * 0.55, w: 1.76, h: 0.07, d: 1.34, tint: [0.72, 0.74, 0.8] })
  m.box({ x: 0.35, y: 3.43, z: -0.15, w: 0.6, h: 0.24, d: 0.5, tint: DARK }).box({ y: 0.1, z: 0.72, w: 0.5, h: 0.05, d: 0.36, tint: DARK })
}

/** How high it reaches, and where the middle of its sign is. */
export const PEAK = 4.42
export const SIGN = 3.86
/**
 * Exchange Square, where MCX is: dark glass between tall pale bands, a blue band over a lobby that is lit all
 * night, and the logo at the top on all four sides. Its front looks out between two places.
 */
function exchange(m: Model) {
  const [w, d] = [1.96, 1.74]
  const round = (r: number, y: number) => (u: number): Tint => [Math.sin(u * Math.PI * 2) * r, y, Math.cos(u * Math.PI * 2) * r]
  // The ground it stands on, a little above the disc.
  const [low, high] = [round(1.42, 0), round(1.38, 0.1)]
  m.sheet(48, 1, (u, v) => (v < 0.5 ? low(u) : high(u)), { kind: KIND.plaza })
  m.sheet(48, 1, (u, v) => round(1.38 * (1 - v), 0.1)(u), { kind: KIND.plaza })
  m.box({ y: 0.1, w, h: 3.42, d, kind: KIND.glass, tint: [0.8, 0.84, 0.92] })
  m.box({ y: 0.52, w: w + 0.12, h: 0.36, d: d + 0.12, kind: KIND.fascia, tint: [0.36, 0.46, 0.78] })
  m.box({ y: 3.5, w: w + 0.08, h: 0.06, d: d + 0.08, tint: [0.72, 0.76, 0.86] })
  m.box({ y: 3.56, w, h: 0.6, d, kind: KIND.sign, tint: [0.8, 0.84, 0.92] })
  m.box({ y: 4.16, w: w + 0.08, h: 0.05, d: d + 0.08, tint: [0.72, 0.76, 0.86] })
  m.box({ x: 0.3, y: 4.21, z: -0.2, w: 0.7, h: 0.17, d: 0.6, tint: DARK })
}

const BUILD = [school, valley, warehouse, estate, library, tower, vault, office]

/** The whole city. The houses between the places come and go with the lights of the one they are nearest to. */
export function build() {
  const m = new Model()
  BUILD.forEach((make, i) => make(m.at(angleOf(i), RING, i, TOPS[i])))
  const chance = random(11)
  const nearest = (a: number) => Math.round((a / (Math.PI * 2)) * PLACES + PLACES) % PLACES
  const ring = (out: number, count: number, tall: (a: number) => number, [w, d]: [number, number], keep = 1) => {
    for (let i = 0; i < count; i++) {
      const a = ((i + (chance() - 0.5) * 0.35) / count) * Math.PI * 2
      const [h, wide, deep, odd] = [tall(a) * (0.62 + chance() * 0.76), w * (0.8 + chance() * 0.4), d * (0.8 + chance() * 0.35), chance()]
      if (chance() > keep) continue
      m.at(a, out + (chance() - 0.5) * 0.16, nearest(a), h + 0.5)
      m.box({ w: wide, h, d: deep, kind: KIND.windows, tint: chance() > 0.5 ? STONE : DARK })
      if (h > 1.3 && odd > 0.4) m.box({ y: h, w: wide * 0.62, h: 0.2 + odd * 0.24, d: deep * 0.62, kind: KIND.windows, tint: DARK })
      else if (h < 0.8) m.box({ y: h, w: wide * 1.08, h: 0.12 + odd * 0.1, d: deep * 1.08, taper: odd > 0.5 ? [1, 0] : [0, 1], tint: ROOF })
    }
  }
  // The middle of town, low enough to leave the one in the middle its front and those behind it their roofs.
  ring(3.22, 21, () => 0.84, [0.6, 0.48])
  ring(4.0, 27, () => 0.98, [0.62, 0.5])
  // Between one place and the next.
  const between = (a: number) => 0.35 + 0.42 * Math.abs(Math.sin((a * PLACES) / 2)) ** 3
  for (const [out, count] of [[5.3, 40], [6.15, 46], [7.0, 52], [7.85, 58]] as const)
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + chance() * 0.04
      const off = Math.abs(((a / (Math.PI * 2)) * PLACES + 0.5) % 1 - 0.5) * ((Math.PI * 2) / PLACES)
      // Every place keeps its ground to itself.
      if (off * out < 2.25 * (out / RING) || chance() > 0.9) continue
      const h = between(a) * (0.7 + chance() * 0.9)
      m.at(a, out, nearest(a), h + 0.4)
      m.box({ w: 0.42 + chance() * 0.16, h, d: 0.42, kind: KIND.windows, tint: chance() > 0.5 ? STONE : DARK })
      m.box({ y: h, w: 0.56, h: 0.17, d: 0.48, taper: chance() > 0.5 ? [1, 0] : [0, 1], tint: ROOF })
    }
  // The last houses before the edge, low enough to look over.
  ring(9.2, 74, () => 0.24, [0.34, 0.3], 0.78)
  // Last, so that it can be drawn on its own.
  m.last = m.index.length
  exchange(m.at(Math.PI / PLACES, 0, CENTRE, PEAK))
  return m
}
