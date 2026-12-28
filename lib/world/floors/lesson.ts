import * as THREE from "three"
import { chance, mix } from "../math"
import { ease, Many, pop, rgb, span } from "../tales/set"
import { boxes, Folk, hop, lerp3, WEAR, type Floor, type House } from "./house"

/*
 * DJ Unicode. A classroom with three steps at the front: mentee, mentor and head. Once Veer is up on
 * the second, eight juniors take their seats and the code on the wall is theirs to follow. Every step lights up as it is reached.
 */

const JUNIORS = 8
const SCREEN = { x: 0.62, y: 1.86, w: 3.3, h: 1.6, z: -1.24 }
const STEPS = [
  { x: -1.12, h: 0.2 },
  { x: -1.62, h: 0.44 },
  { x: -2.12, h: 0.68 },
]
const SEAT = [-0.62, 0, 0.95] as const
/** Where they stand, and when they set off for the next place. */
const WAY = [SEAT, ...STEPS.map(({ x, h }) => [x, h, -0.62] as const)]
const LEAVES = [0.5, 1.5, 4.6]
const INK = ["#e8a184", "#e6c889", "#8ccdb0", "#eceef5", "#9fabea"].map(rgb)

/** Lines of code: how far in each one starts, and the words on it. */
const LINES = [0, 1, 2, 2, 1, 1, 0].map((deep, row) => {
  let x = deep * 0.26
  return Array.from({ length: 2 + Math.floor(chance(row + 3) * 2.6) }, (_, k) => {
    const w = 0.2 + chance(row * 7 + k) * 0.42
    const word = { x: x + w / 2, w, row, k }
    x += w + 0.08
    return word
  })
})
const WORDS = LINES.flat()

export default class Lesson implements Floor {
  private words: Many
  private desks: Many
  private folk: Folk
  /** A line of light along every step, which comes on when it is reached. */
  private edges: Many
  private light: THREE.Color

  constructor(set: House, tint: THREE.Color) {
    const still = boxes(set, 8, 0.012)
    still.put(SCREEN.x, SCREEN.y, SCREEN.z - 0.06, SCREEN.w + 0.16, SCREEN.h + 0.16, 0.08, "#12151f")
    for (const { x, h } of STEPS) still.put(x, h / 2, -0.62, 0.5, h, 0.95, "#e6e1d8")
    still.done()
    this.words = new Many(set, new THREE.BoxGeometry(1, 1, 1), WORDS.length + 1, { airy: true })
    // A desk and a laptop for everyone, whose screens light up once the lesson is on.
    this.desks = new Many(set, new THREE.BoxGeometry(1, 1, 1), (JUNIORS + 1) * 3, { paint: "shine = .4;" })
    this.folk = new Folk(set, JUNIORS, tint, JUNIORS)
    this.edges = new Many(set, new THREE.BoxGeometry(1, 1, 1), STEPS.length, { airy: true, paint: "shine = 0.;" })
    this.light = tint.clone().lerp(rgb("#ffffff"), 0.45)
  }

  update(t: number, time: number) {
    const typed = (Math.max(0, t - 0.3) * 9) % (WORDS.length + 26)
    let end = { x: 0, row: 0 }
    WORDS.forEach(({ x, w, row, k }, i) => {
      const on = span(typed, i, i + 1)
      if (on > 0) end = { x: x - w / 2 + w * on, row }
      this.words.place(i, SCREEN.x - SCREEN.w / 2 + 0.2 + x - (w * (1 - on)) / 2, SCREEN.y + SCREEN.h / 2 - 0.22 - row * 0.196, SCREEN.z).size(i, w * on, 0.085, 0.04).tint(i, INK[(row * 2 + k) % INK.length], 0.95)
    })
    const blink = Math.sin(time * 7) > -0.2 && t > 0.3 ? 1 : 0
    this.words.place(WORDS.length, SCREEN.x - SCREEN.w / 2 + 0.26 + end.x, SCREEN.y + SCREEN.h / 2 - 0.22 - end.row * 0.196, SCREEN.z).size(WORDS.length, 0.03 * blink, 0.13 * blink, 0.05).tint(WORDS.length, INK[3], 1)
    this.words.flush()

    for (let i = 0; i <= JUNIORS; i++) {
      const [c, r] = [i % 4, Math.floor(i / 4)]
      const veer = i === JUNIORS
      const x = veer ? SEAT[0] : 0.12 + c * 0.66 + r * 0.06
      const z = veer ? SEAT[2] : 0.2 + r * 0.78
      const come = veer ? 1 : pop(t, 1.9 + i * 0.14, 2.3 + i * 0.14)
      // A hand goes up now and then, and someone bounces in their seat.
      const eager = Math.max(0, Math.sin(time * 0.9 + i * 2.3) - 0.8) * 1.2
      if (!veer) this.folk.stand(i, x, 0, z + 0.24, 1.2 * come, WEAR[(i * 5 + 1) % WEAR.length], Math.sin(time * 1.1 + i) * 0.015, Math.PI, 0.05 - eager * 0.3)
      const d = i * 3
      this.desks.place(d, x, 0.46, z - 0.16).size(d, 0.56, 0.028, 0.34).tint(d, DESK)
      this.desks.place(d + 1, x, 0.23, z - 0.28).size(d + 1, 0.5, 0.45, 0.018).tint(d + 1, DARK)
      const lit = veer ? 0 : come
      this.desks.place(d + 2, x, 0.565, z - 0.25).size(d + 2, 0.27, 0.18, 0.012).turn(d + 2, -0.25, 0, 0).tint(d + 2, lit > 0.5 ? LIT : DARK, lit * 0.7)
    }
    this.desks.flush()

    // From a seat of their own, up one step after another.
    let at: readonly [number, number, number] = WAY[0]
    let lean = Math.sin(time * 1.2) * 0.012
    LEAVES.forEach((when, i) => {
      const go = span(t, when, when + 0.5)
      if (go <= 0) return
      const [x, y, z] = lerp3(WAY[i], WAY[i + 1], ease(go, 0, 1))
      at = [x, y + hop(go, 0.3), z]
      if (go < 1) lean = -0.08 * Math.sin(go * Math.PI)
    })
    const talking = t > 2.2 ? Math.abs(Math.sin(time * 3.1)) * 0.012 : 0
    const under = STEPS.reduce((high, s) => (Math.abs(at[0] - s.x) < 0.25 && at[2] < -0.1 ? s.h : high), 0)
    this.folk.veerAt(at[0], at[1] + talking, at[2], 1.34, lean + talking, mix(Math.PI, 0.4, span(t, 1.1, 1.9)), under)
    this.folk.flush()

    STEPS.forEach(({ x, h }, i) => {
      const on = ease(t, LEAVES[i] + 0.35, LEAVES[i] + 0.75)
      this.edges.place(i, x, h - 0.022, -0.14).size(i, 0.5 * on, 0.022, 0.014).tint(i, this.light, 1)
    })
    this.edges.flush()
  }
}
const DESK = rgb("#e9e4da")
const DARK = rgb("#1b1f2b")
const LIT = rgb("#cfe0ff")
