import { HUES, tools } from "../tools"
import { clamp, easeOut, mix, smooth } from "./math"

/*
 * The light that comes off the skill disc: one ray for every tool. This works out where each of them
 * points and where its name stands. The room draws the rays from it and the page places the names, so
 * the two always meet. All in CSS pixels from the top left.
 */

export type LightScore = {
  /** The room's lights going down, and the disc moving to where it is lit. */
  dim: number
  aside: number
  /** The white beam coming in, and then the rays coming out. */
  beam: number
  split: number
  /** One group opened wide, from 0 where all are alike, and which one: 0 to 5. */
  near: number
  focus: number
  /** The rays folding back into one. */
  join: number
  through: number
}

export type Ray = {
  /** Where it ends, and which way it points. */
  x: number
  y: number
  turn: number
  /** How bright and how wide it is. */
  light: number
  wide: number
  /** Of its name: size against the largest, and how much of it can be seen. Then the same for its projects. */
  size: number
  show: number
  told: number
  /** How much of the light between it and the next one there is, which is less the further they are apart. */
  haze: number
}

const TURN = Math.PI / 180
/** Degrees between two rays when all are alike, in an open group, and in a closed one. */
const STEP = { wide: { even: 1.78, open: 6.4, shut: 1.7 }, tall: { even: 2.5, open: 3.2, shut: 1.7 } }
/** Beyond this many degrees from the middle, rays crowd together, and none goes further than the second. */
const CROWD = [26, 54] as const
/** Room for the largest name and its projects, as a share of the unit everything is measured in. */
const LONGEST = 0.6

export class Fan {
  readonly rays: Ray[] = tools.map(() => ({ x: 0, y: 0, turn: 0, light: 0, wide: 1, size: 1, show: 0, told: 0, haze: 0 }))
  /** How far each group is open. */
  readonly open = HUES.map(() => 0)
  /** Where the disc stands and the light lands on it, and where the beam comes from. */
  readonly disc = { x: 0, y: 0, r: 1 }
  readonly from = { x: 0, y: 0 }
  readonly lamp = { x: 0, y: 0 }
  /** What everything is measured in, and the size of the largest names. */
  unit = 1
  text = 1
  private w = 1
  private h = 1
  private head = 0
  private tall = false
  private gaps = new Float64Array(tools.length)
  private weights = new Float64Array(tools.length)

  /** `head` is the height of the header. */
  fit(w: number, h: number, tall: boolean, head: number) {
    Object.assign(this, { w, h, tall, head })
    const { disc, from, lamp } = this
    if (tall) {
      this.unit = h
      this.text = Math.min(w * 0.056, h * 0.0275, 34)
      disc.r = Math.min(w * 0.33, h * 0.165)
      disc.x = w * 0.34
      disc.y = head + disc.r + h * 0.012
      from.x = disc.x + disc.r * 0.36
      from.y = disc.y + disc.r * 0.06
      lamp.x = w * 0.86
      lamp.y = -h * 0.06
      return
    }
    const u = (this.unit = Math.min(h, w / 1.96))
    this.text = u * 0.047
    const [left, top] = [Math.max(0, w - u * 1.86) * 0.28, (h - u) * 0.53]
    disc.r = u * 0.35
    disc.x = left + u * 0.4
    disc.y = top + u * 0.52
    from.x = disc.x + disc.r * 0.34
    from.y = disc.y + disc.r * 0.045
    lamp.x = from.x + u * 0.225
    lamp.y = -u * 0.08
  }

  /** `pick` is the tool that is singled out, and `picked` how much. */
  update(s: LightScore, pick: number | null, picked: number) {
    const { rays, gaps, weights, from, unit, tall, w, h } = this
    const { even, open, shut } = STEP[tall ? "tall" : "wide"]
    this.open.forEach((_, i) => (this.open[i] = clamp(1 - Math.abs(i - s.focus)) * s.near * (1 - s.join)))
    let sum = 0
    let middle = 0
    let weight = 0
    tools.forEach((t, i) => {
      const near = clamp(1 - Math.abs(t.group - s.focus))
      const gap = mix(even, mix(shut, open, near * near * (3 - 2 * near)), s.near)
      weights[i] = near
      gaps[i] = gap
      middle += (sum + gap / 2) * near
      weight += near
      sum += gap
    })
    const centre = mix(sum / 2, middle / weight, s.near)
    const grown = easeOut(clamp(s.split * 1.9))
    const apart = smooth(0.25, 1, s.split) * (1 - s.join)
    const folded = 1 - smooth(0, 0.4, s.join)
    let at = 0
    rays.forEach((ray, i) => {
      const t = tools[i]
      const near = weights[i]
      const raw = at + gaps[i] / 2 - centre
      at += gaps[i]
      const over = Math.max(0, Math.abs(raw) - CROWD[0])
      const squeeze = Math.tanh(over / (CROWD[1] - CROWD[0]))
      const crowded = over > 0 ? 1 - squeeze * squeeze : 1
      const chosen = pick === null ? 1 : i === pick ? 1.6 : 0.16
      ray.light = mix(0.62, mix(0.2, 1.15, near), s.near) * mix(1, chosen, picked) * smooth(0, 0.12, s.split)
      ray.wide = mix(0.0013, mix(0.0009, 0.0028, near), s.near) * (tall ? Math.min(h, w * 1.7) * 0.9 : unit)
      ray.haze = (even / gaps[i]) * mix(1, chosen, picked)
      if (tall) {
        // Going down the page. The open group's names stand under one another, on a curve.
        const pitch = h * 0.061
        const y = h * 0.615 + (t.place - (t.of - 1) / 2) * pitch
        const down = clamp((y - h * 0.42) / (h * 0.38))
        // Further out the further down, so that every ray is on its own all the way.
        const x = w * mix(0.475, 0.07, down ** 1.45)
        const angle = (mix(56, 94, s.near) + raw * apart) * TURN
        const long = Math.hypot(w, h)
        const settled = smooth(0.35, 0.9, near) * s.near * apart
        ray.x = mix(from.x, mix(from.x + Math.cos(angle) * long, x, settled), grown)
        ray.y = mix(from.y, mix(from.y + Math.sin(angle) * long, y, settled), grown)
        ray.turn = 0
        ray.size = 1
        ray.show = smooth(0.62, 1, near) * smooth(0.6, 1, s.near) * folded
        ray.told = 1
      } else {
        const angle = ((over > 0 ? Math.sign(raw) * (CROWD[0] + (CROWD[1] - CROWD[0]) * squeeze) : raw) + 1.6 * (1 - s.near)) * apart * TURN
        // As far as there is room for, up to what looks best.
        const most = (w - from.x) / unit - LONGEST - 0.05
        const long = mix(0.8, mix(0.72, Math.min(0.7, most), near), s.near) * grown * unit
        ray.x = from.x + Math.cos(angle) * long
        ray.y = from.y + Math.sin(angle) * long
        ray.turn = angle
        ray.size = mix(0.48, mix(0.33, 1, near), s.near)
        const spaced = smooth(0.7, 1.5, gaps[i] * crowded)
        ray.show = mix(1, Math.max(near, 0.42 * spaced), s.near) * smooth(0.86, 1, grown) * smooth(0.6, 1, s.split) * folded * smooth(this.head * 0.8, this.head * 1.4, ray.y)
        ray.told = smooth(0.75, 1, near) * s.near
      }
      ray.show *= mix(1, pick === null || i === pick ? 1 : 0.24, picked)
    })
  }
}
