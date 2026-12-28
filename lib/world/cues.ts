import type { Opening } from "../opening"
import { route } from "./math"

/* When everything in the openings happens, as shares of the scroll that each one plays over. */

/** From this long before the end, the name is back in its place above the shelf. */
export const RISE = 0.91

/** When each line on the page is there to be read. */
export const SAID: Record<Opening, readonly (readonly [from: number, to: number])[]> = {
  grooves: [],
  pieces: [
    [0.23, 0.42],
    [0.5, 0.69],
    [0.77, 0.9],
  ],
  player: [[0.69, 0.86]],
}

// ---------- Into the grooves ------------------------------------------------------------

/** Length of the tunnel, whose mouth is at 0. */
export const LONG = 160
/** Going through the hole in the dot of the i. */
export const DIVE = 0.17
/** Where the facts stand in the tunnel. */
export const FACTS = [-25, -60, -95, -130]
/** The way through: slowly past each of the facts, quickly between them. */
export const ride = route([
  [DIVE, 1],
  ...FACTS.flatMap((z, i) => [[0.245 + i * 0.145, z + 11] as const, [0.325 + i * 0.145, z + 6.4] as const]),
  [0.9, -LONG + 13],
  [0.985, -LONG - 0.6],
  [1, -LONG - 1.6],
])
/** The tunnel winds, but not at its ends. */
export function bend(z: number) {
  const s = Math.min(1, Math.max(0, -z / LONG))
  const b = Math.sin(s * Math.PI) ** 2
  return { x: b * 7 * Math.sin(s * 11 + 0.5), y: b * 5 * Math.sin(s * 15) }
}
/** The same for the graphics card. */
export const BEND = /* glsl */ `
vec2 bend(float z) {
  float s = clamp(-z / ${LONG.toFixed(1)}, 0., 1.);
  float b = sin(s * 3.14159265);
  return b * b * vec2(7. * sin(s * 11. + .5), 5. * sin(s * 15.));
}`

// ---------- 5,000 pieces ----------------------------------------------------------------

/** One disc for each person using EduConnect. */
export const PIECES = 5000
export const TEAMS = 40
/** The name crumbles, then each change from one picture to the next. */
export const CHANGES = { crumble: [0.03, 0.27], stacks: [0.41, 0.54], wheel: [0.68, 0.8], away: [0.87, 1] } as const

/**
 * How many discs are in each team's stack, using all of them. Only the order of the two tallest
 * means anything: Veer's team came second.
 */
export function stacks() {
  const mine = 23
  const first = 32
  const share = Array.from({ length: TEAMS }, (_, i) => {
    const v = Math.sin(i * 12.9 + 4.1) * 43758.5453
    return i === first ? 2.05 : i === mine ? 1.8 : 0.42 + (v - Math.floor(v)) * 0.95
  })
  const all = share.reduce((a, b) => a + b)
  const counts = share.map((s) => Math.floor((s / all) * PIECES))
  // What rounding left over goes on the winner's.
  counts[first] += PIECES - counts.reduce((a, b) => a + b)
  return { counts, mine }
}

// ---------- The player ------------------------------------------------------------------

/** The name falls, the parts come in one after another, close up, play, and the disc leaves. */
export const PLAYER = { fall: [0.03, 0.14], first: 0.1, every: 0.053, takes: 0.105, close: [0.59, 0.68], play: [0.68, 0.75], open: [0.83, 0.88], leave: [0.86, 1] } as const
