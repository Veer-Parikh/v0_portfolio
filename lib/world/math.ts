export const clamp = (v: number, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v)
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
export const easeOut = (t: number) => 1 - (1 - t) ** 3
export const easeIn = (t: number) => t * t * t
export const easeOutBack = (t: number, over = 1.4) => 1 + (over + 1) * (t - 1) ** 3 + over * (t - 1) ** 2
/** Frame-rate independent approach to a target. */
export const damp = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt))
/** Signed distance on a loop of n, centred on zero. */
export const wrap = (v: number, n: number) => ((((v + n / 2) % n) + n) % n) - n / 2
/** The shorter way round a loop of n from one place to another: 1 is onwards, -1 is back. */
export const shorter = (from: number, to: number, n: number) => (wrap(to - from, n) < 0 ? -1 : 1)

/** Turns steady scroll into arrive, rest, leave: still for the first and last fifth of each step. */
export function dwell(p: number, rest = 0.2) {
  const i = Math.floor(p)
  const t = clamp((p - i - rest) / (1 - 2 * rest))
  return i + t * t * t * (t * (6 * t - 15) + 10)
}

/** Deterministic 0 to 1 noise, so every visit is staged the same way. */
export const chance = (n: number) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return v - Math.floor(v)
}

/**
 * A smooth way through these places, each at its own moment, that never goes back on itself between
 * them. Returns where it is, and how fast it is going.
 */
export function route(keys: readonly (readonly [at: number, place: number])[]) {
  const slope = (i: number) => (keys[i + 1][1] - keys[i][1]) / (keys[i + 1][0] - keys[i][0])
  const speeds = keys.map((_, i) => {
    if (i === 0) return slope(0)
    if (i === keys.length - 1) return slope(i - 1)
    const [a, b] = [slope(i - 1), slope(i)]
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
  })
  return (v: number) => {
    const t = clamp(v, keys[0][0], keys[keys.length - 1][0])
    let i = 0
    while (i < keys.length - 2 && t > keys[i + 1][0]) i++
    const wide = keys[i + 1][0] - keys[i][0]
    const u = (t - keys[i][0]) / wide
    const [p, q, m, n] = [keys[i][1], keys[i + 1][1], speeds[i] * wide, speeds[i + 1] * wide]
    const [a, b] = [2 * p - 2 * q + m + n, 3 * q - 3 * p - 2 * m - n]
    return { place: ((a * u + b) * u + m) * u + p, speed: ((3 * a * u + 2 * b) * u + m) / wide }
  }
}

/**
 * Before Work, in viewport heights: how long the opening plays, and how long the shelf then holds
 * still for the discs to arrive.
 */
export const OPENING = { play: 5, rest: 0.9 } as const
export const LEAD = OPENING.play + OPENING.rest

/** Scroll lengths of the Work section, in viewport heights. */
const UNBOX = 0.95
const STEP = 0.8
const EXIT = 0.85

export function timeline(count: number) {
  const last = UNBOX + (count - 1) * STEP
  return {
    length: last + EXIT,
    stationAt: (i: number) => UNBOX + i * STEP,
    at(px: number, viewport: number) {
      const v = px / viewport
      return {
        unbox: clamp(v / UNBOX),
        station: clamp((v - UNBOX) / STEP, 0, count - 1),
        exit: clamp((v - last) / EXIT),
      }
    },
  }
}

/** The held screens after Work, in viewport heights from the top of each section. */
const STOPS = 6
const STRIDE = { first: 0.66, step: 0.72, weave: 1.42 } as const
const LAST = STRIDE.first + (STOPS - 2) * STRIDE.step + STRIDE.weave
/** The reader goes along the lanyard, card by card, and then the little disc comes off the last one. */
export const EXPERIENCE = { in: [-0.5, 0.1], hand: LAST + 0.22, hold: LAST + 1.14 } as const
/** Scroll position at which a card is on show, the oldest first. The way to the last one is longer: that is where the ribbons are woven. */
export const stopAt = (k: number) => (k === STOPS - 1 ? LAST : STRIDE.first + k * STRIDE.step)
const along = route([
  // The first ribbon draws itself in behind the title, and then its card comes.
  [EXPERIENCE.in[0], -1],
  [EXPERIENCE.in[1] - 0.06, -0.58],
  [EXPERIENCE.in[1] + 0.16, -0.48],
  ...Array.from({ length: STOPS - 1 }, (_, k) => [stopAt(k), k] as const),
  [stopAt(4) + 0.28, 4.14],
  [stopAt(4) + 0.6, 4.43],
  [stopAt(4) + 1.08, 4.575],
  [LAST, STOPS - 1],
])
/** How many cards along the reader is. */
export const travel = (v: number) => along(v).place
export const ABOUT = { in: [-0.42, 0.12], leave: [0.5, 0.74], hold: 1 } as const
/** The light on the skill disc: it goes dark, a beam comes in, and every group of tools opens in turn. */
const GROUPS = 6
const OPENED = { first: 1.14, step: 0.52 } as const
const FOLD = OPENED.first + GROUPS * OPENED.step
export const LIGHT = {
  dim: [-0.42, -0.06],
  aside: [-0.36, 0.12],
  beam: [0.02, 0.2],
  split: [0.18, 0.72],
  near: [0.92, 1.16],
  ...OPENED,
  join: [FOLD - 0.02, FOLD + 0.26],
  through: [FOLD + 0.22, FOLD + 1.55],
  hold: FOLD + 1.55,
} as const
/** Scroll position at which a group of tools is open, and which one is. */
export const groupAt = (i: number) => LIGHT.first + (i + 0.5) * LIGHT.step
export const opened = (v: number) => dwell(clamp((v - LIGHT.first) / LIGHT.step - 0.5, 0, GROUPS - 1), 0.24)
/** The night city: through the hole it is a map, which tips over into a skyline before the words come in beside it. */
export const CONTACT = { tip: [-0.42, 0.62], in: [0.3, 0.68], hold: 1 } as const
/**
 * A project's own page, in viewport heights: the length of each of its three parts, how long the last
 * one is held, how long the world takes to go back into its case, and how long that rests.
 */
export const STORY = { step: 1.15, rest: 0.2, pack: 0.75, hold: 0.3, length: 3 * 1.15 + 0.2 + 0.75 + 0.3 } as const
/** How far the story has got: 0 is the first look and 3 the end of the third part. Then how much is back in the case. */
export function telling(v: number) {
  return { b: clamp(v / STORY.step, 0, 3), pack: clamp((v - 3 * STORY.step - STORY.rest) / STORY.pack) }
}
/** Scroll position at which a part has been played out and its words can be read. */
export const partAt = (i: number) => (i + 0.92) * STORY.step

/** Inline style for a section's link target: where its scene has settled. */
export const at = (screens: number) => ({ top: `${(screens * 100).toFixed(2)}svh` })
