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

/** One moment of a heavy wheel with n places, turning to bring one of them to the front. */
export function wheel(w: { at: number; speed: number }, to: number, n: number, dt: number) {
  w.speed = clamp(w.speed + (wrap(to - w.at, n) * 18 - w.speed * 8.5) * dt, -3, 3)
  w.at += w.speed * dt
}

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
export const EXPERIENCE = { in: [-0.5, 0.08], first: 0.12, step: 0.32, out: [2.12, 2.62], hold: 2.62 } as const
export const ABOUT = { in: [-0.42, 0.12], leave: [0.72, 1.02], through: [0.78, 2.15], hold: 2.15 } as const
export const CONTACT = { in: [-0.06, 0.34], hold: 0.42 } as const
/** Scroll position at which a role is on show. */
export const roleAt = (i: number) => EXPERIENCE.first + (i + 0.5) * EXPERIENCE.step
/** Inline style for a section's link target: where its scene has settled. */
export const at = (screens: number) => ({ top: `${(screens * 100).toFixed(2)}svh` })
