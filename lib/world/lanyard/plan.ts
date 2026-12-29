import { clamp, mix, smooth } from "../math"

/*
 * The lanyard as plain numbers: where every ribbon runs, how light is kept from it, and the way the reader
 * goes along it. Six ribbons, oldest role first. The first five end where the last one begins, side by side,
 * so that it is made of them.
 */

export const RIBBONS = 6
const LAST = RIBBONS - 1
/** From one card to the next, across and up. */
export const STEP = 8.6
export const RISE = 0.5
export const acrossAt = (k: number) => k * STEP
export const upAt = (k: number) => k * RISE
/** Where a card hangs, from the place its ribbon is at: the lowest point of the ribbon, and the clip under it. */
export const RING = 0.9
export const CLIP = { y: 0.76, z: 1 } as const

/** Where the five become one, and how wide that one is. */
const JOIN = acrossAt(4) + STEP * 0.62
const WIDE = 0.74
/** The way the ribbons take together, behind the cards. */
const bundleY = (x: number) => 1.36 + (x / STEP) * RISE + 0.2 * Math.sin(x * 0.42 + 0.6)
const bundleZ = (x: number) => -2 + 0.5 * Math.sin(x * 0.29 + 1.2)
/** Which stripe of the last ribbon each of the others becomes, from the top. */
export const LANE = [2, 1, 3, 0, 4] as const

/** A place on the way of a ribbon: across, up, towards the reader, how far it has rolled over, how wide it is. */
type Knot = readonly [x: number, y: number, z: number, roll: number, wide: number]

function knots(k: number): Knot[] {
  const [x, y] = [acrossAt(k), upAt(k)]
  if (k === LAST) {
    const from = bundleY(JOIN)
    return [
      // A hair behind the ends of the others.
      [JOIN, from, -1.004, 0, WIDE],
      [JOIN + 0.5, from - 0.02, -0.96, 0, WIDE],
      [JOIN + 1.4, from - 0.12, -0.6, -0.3, WIDE],
      [x - 1.25, y + 1.84, 0.4, 0.2, 0.56],
      [x - 0.38, y + 1.5, 0.9, 0.5, 0.42],
      [x, y + RING, 1, 1.45, 0.34],
      [x + 0.38, y + 1.5, 0.85, 0.6, 0.42],
      [x + 1.4, y + 1.86, 0.2, 0.15, 0.54],
      [x + 3.6, y + 1.3, -0.4, -0.5, 0.62],
      [x + 6.4, y + 2.3, 0.6, 0.6, 0.62],
      [x + 10, y + 4.4, 1.6, -0.4, 0.62],
    ]
  }
  // In from the upper left, close to the reader, down through the clip and up into the bundle.
  const way: Knot[] = [
    [x - 9.6, y + 3.4, 2.6, 1.1, 0.62],
    [x - 7.2, y + 1.5, 2.1, 0.5, 0.62],
    [x - 5, y + 0.95, 1.5, -0.55, 0.6],
    [x - 3, y + 1.45, 0.9, 0.35, 0.54],
    [x - 1.3, y + 1.88, 0.8, 0.2, 0.44],
    [x - 0.36, y + 1.42, 0.95, 0.55, 0.32],
    [x, y + RING, 1, 1.45, 0.28],
    [x + 0.34, y + 1.42, 0.85, 0.7, 0.32],
    [x + 1.25, y + 1.98, 0.1, 0.25, 0.42],
  ]
  const turn = (k * Math.PI * 2) / LAST
  for (let at = x + 2.8; at < JOIN - 4.4; at += 1.15) {
    const a = at * 0.62 + turn
    way.push([at, bundleY(at) + Math.cos(a) * 0.5, bundleZ(at) + Math.sin(a) * 0.7, Math.sin(a * 0.5 + k) * 0.8, 0.46])
  }
  // Braided with the others, a little tighter all the time.
  for (let j = 0; j < 9; j++) {
    const d = -3.6 + j * 0.34
    const a = d * 2.05 + turn
    const loose = 1 - j / 11
    way.push([JOIN + d, bundleY(JOIN + d) + Math.sin(a) * 0.36 * loose + 0.02, -1 + Math.sin(a * 2) * 0.17 * loose, Math.cos(a) * 0.2, 0.235 - j * 0.008])
  }
  // Then flat, each in its own lane.
  const lane = (2 - LANE[k]) * (WIDE / LAST)
  for (const d of [-0.36, -0.18, 0.012]) way.push([JOIN + d, bundleY(JOIN) + lane, -1, 0, WIDE / LAST])
  return way
}

export const PARTS = 900
/** A ribbon in `PARTS` pieces: its middle line, which way it runs and lies, its width, and its length so far, also counted in widths. */
export type Way = { at: Float32Array; along: Float32Array; across: Float32Array; wide: Float32Array; far: Float32Array; turns: Float32Array }

export function sweep(k: number): Way {
  const way = knots(k)
  const n = way.length - 1
  const at = new Float32Array((PARTS + 1) * 3)
  const along = new Float32Array((PARTS + 1) * 3)
  const across = new Float32Array((PARTS + 1) * 3)
  const [wide, far, turns, roll] = [0, 1, 2, 3].map(() => new Float32Array(PARTS + 1))
  // A curve that goes through every knot.
  const curve = (f: number, c: number) => {
    const i = Math.min(n - 1, Math.floor(f))
    const t = f - i
    const [a, b, d, e] = [i - 1, i, i + 1, i + 2].map((j) => way[clamp(j, 0, n)][c])
    return 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t)
  }
  // Pieces of much the same length, but shorter where a lot happens.
  const FINE = 1600
  const gone = new Float32Array(FINE + 1)
  for (let i = 1, x = way[0][0], y = way[0][1], z = way[0][2]; i <= FINE; i++) {
    const [a, b, c] = [0, 1, 2].map((k) => curve((i / FINE) * n, k))
    gone[i] = gone[i - 1] + Math.hypot(a - x, b - y, c - z)
    ;[x, y, z] = [a, b, c]
  }
  const done = (i: number) => gone[i] / gone[FINE] + i / FINE
  for (let s = 0, i = 0; s <= PARTS; s++) {
    const share = (s / PARTS) * 2
    while (i < FINE - 1 && done(i + 1) < share) i++
    const f = ((i + clamp((share - done(i)) / (done(i + 1) - done(i)))) / FINE) * n
    for (let c = 0; c < 3; c++) at[s * 3 + c] = curve(f, c)
    roll[s] = curve(f, 3)
    wide[s] = curve(f, 4)
    if (!s) continue
    const o = s * 3
    const step = Math.hypot(at[o] - at[o - 3], at[o + 1] - at[o - 2], at[o + 2] - at[o - 1])
    far[s] = far[s - 1] + step
    turns[s] = turns[s - 1] + (step * 2) / (wide[s] + wide[s - 1])
  }
  for (let s = 0; s <= PARTS; s++) {
    const [a, b] = [Math.max(0, s - 1) * 3, Math.min(PARTS, s + 1) * 3]
    const t = [at[b] - at[a], at[b + 1] - at[a + 1], at[b + 2] - at[a + 2]]
    const long = Math.hypot(t[0], t[1], t[2])
    for (let c = 0; c < 3; c++) along[s * 3 + c] = t[c] /= long
    // Its face towards the reader, as far as the way it runs allows, and then rolled over.
    const face = [-t[2] * t[0], -t[2] * t[1], 1 - t[2] * t[2]]
    const size = Math.hypot(face[0], face[1], face[2])
    for (let c = 0; c < 3; c++) face[c] /= size
    const side = [face[1] * t[2] - face[2] * t[1], face[2] * t[0] - face[0] * t[2], face[0] * t[1] - face[1] * t[0]]
    const [cos, sin] = [Math.cos(roll[s]), Math.sin(roll[s])]
    for (let c = 0; c < 3; c++) across[s * 3 + c] = side[c] * cos + face[c] * sin
  }
  return { at, along, across, wide, far, turns }
}

/** How far along its own ribbon a card hangs. */
export function hungAt({ at, far }: Way, k: number) {
  let best = 0
  let near = Infinity
  for (let s = 0; s <= PARTS; s++) {
    const d = Math.hypot(at[s * 3] - acrossAt(k), at[s * 3 + 1] - upAt(k) - RING, at[s * 3 + 2] - CLIP.z)
    if (d < near) [near, best] = [d, s]
  }
  return far[best]
}
/** How far along a ribbon the reader can see, when that is as far across as `x`. */
export function reaches({ at, far }: Way, x: number) {
  for (let s = 0; s <= PARTS; s++) if (at[s * 3] >= x) return far[s]
  return Infinity
}

const KEY = [-0.348, 0.795, 0.497] as const
/** How much of the light from above the other ribbons keep from each piece of this one, from 0 to 1. */
export function covered(ways: readonly Way[], own: number) {
  const dark = new Float32Array(PARTS + 1)
  const mine = ways[own].at
  for (let s = 0; s <= PARTS; s += 3) {
    let most = 0
    const [x, y, z] = [mine[s * 3], mine[s * 3 + 1], mine[s * 3 + 2]]
    ways.forEach(({ at, wide }, k) => {
      for (let j = 0; j <= PARTS; j += 6) {
        if (k === own && Math.abs(j - s) < 60) continue
        const dx = at[j * 3] - x
        if (dx > 2.4 || dx < -2.4) continue
        const [dy, dz] = [at[j * 3 + 1] - y, at[j * 3 + 2] - z]
        const up = dx * KEY[0] + dy * KEY[1] + dz * KEY[2]
        if (up < 0.07 || up > 2.4) continue
        const off = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - up * up))
        most = Math.max(most, (1 - smooth(wide[j] * 0.25, wide[j] * 0.65 + up * 0.3, off)) * (1 - up / 2.6))
      }
    })
    dark[s] = most
  }
  for (let s = 0; s <= PARTS; s++) {
    const a = s - (s % 3)
    dark[s] = mix(dark[a], dark[Math.min(PARTS, a + 3)], (s - a) / 3)
  }
  // Shadows this large are soft at their edges.
  const SOFT = 9
  return dark.map((_, s) => {
    let sum = 0
    for (let j = -SOFT; j <= SOFT; j++) sum += dark[clamp(s + j, 0, PARTS)]
    return sum / (SOFT * 2 + 1)
  })
}

type Point = { x: number; y: number; z: number }
/** Where the reader stands at a card: how far beside it, how far away, and how much higher. */
export type Stand = { side: number; away: number; up: number }

/** Arrive, rest, leave: the reader stays with a card for a while, and then travels to the next one. */
export function pausing(t: number, rest = 0.16) {
  const i = Math.floor(t)
  const f = clamp((t - i - rest) / (1 - 2 * rest))
  return i + f * f * f * (f * (6 * f - 15) + 10)
}
/** How close the reader is to the weave between the fifth card and the last, and how much of what it says is there. */
export const weaving = (t: number) => smooth(4.18, 4.42, t) * (1 - smooth(4.62, 4.86, t))
export const saying = (t: number) => smooth(4.32, 4.42, t) * (1 - smooth(4.58, 4.67, t))

/** Where the reader is and what they look at, `t` cards along. Returns how far they lean into the curve. */
export function follow(t: number, stand: Stand, half: number, tall: boolean, eye: Point, look: Point) {
  const at = pausing(t)
  const f = at - Math.floor(at)
  const moving = 4 * f * (1 - f)
  const x = acrossAt(at) - stand.side
  const y = upAt(at) + stand.up + moving * 0.35
  let [ex, ey, ez] = [x - moving * 0.5, y, stand.away + moving * 1.2]
  let [lx, ly, lz] = [x + moving * 0.9, y, 0]
  const close = weaving(t)
  if (close > 0) {
    // A narrow screen shows only a part of it, so there the reader goes all the way along.
    const on = JOIN + (tall ? (t - 4.5) * 7 + 0.55 : (t - 4.52) * 2.6)
    const away = tall ? 5.2 : 3.9 * clamp(5.4 / half, 1, 1.4)
    ex = mix(ex, on - (tall ? 0.5 : 0.75), close)
    ey = mix(ey, bundleY(JOIN) - 0.25, close)
    ez = mix(ez, away, close)
    lx = mix(lx, on - (tall ? 0.7 : 0.9), close)
    ly = mix(ly, bundleY(JOIN) - 0.1, close)
    lz = mix(lz, -1, close)
  }
  Object.assign(eye, { x: ex, y: ey, z: ez })
  Object.assign(look, { x: lx, y: ly, z: lz })
  return moving * -0.035
}

/**
 * How far a ribbon has been drawn, as a share of what could be seen of it. Each is drawn once, as the reader sets
 * off for its card; the last one grows out of the others by itself.
 */
export const drawn = (t: number, k: number) => (k === LAST ? 1 : smooth(k - 0.98, k - (k ? 0.3 : 0.52), t))
/** How far a card has come in. */
export const hangs = (t: number, k: number) => smooth(-0.62, -0.06, pausing(t) - k)

/** The last card's disc has come off: how high everything else has been pulled up by then. */
export const pulled = (hand: number) => smooth(0.3, 0.8, hand) ** 1.5 * 8.5
