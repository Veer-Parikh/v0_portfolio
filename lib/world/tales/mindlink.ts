import * as THREE from "three"
import { chance, mix } from "../math"
import { block, ease, Many, part, pop, rgb, Sign, Stage, type Aim, type Beat, type Tale } from "./set"

/*
 * MindLink. A file of code you could walk over: every word stands up from the page. What one cursor
 * types lands on three screens at once, the camera rides behind another one, and older versions
 * stand in line until one of them is pulled back to the front.
 */

const W = 4.3
const H = 3.5
const LINE = 0.27
const CHAR = 0.092
const COLOURS = ["#ffb5be", "#ffffff", "#ffd36e", "#7fe0d0", "#a9b8ff"].map(rgb)

type Word = { x: number; y: number; w: number; c: number; line: number; k: number }
/** The file, as indents and words: length and colour. */
const FILE: [number, ...[number, number][]][] = [
  [0, [6, 0], [7, 1], [4, 0], [8, 3]],
  [0, [6, 0], [10, 1], [4, 0], [6, 3]],
  [0, [8, 0], [9, 2], [6, 1]],
  [1, [5, 0], [6, 1], [9, 2], [5, 4]],
  [1, [5, 0], [4, 1], [12, 2]],
  [1, [2, 0], [9, 1], [3, 4]],
  [2, [7, 2], [6, 3], [5, 1]],
  [2, [6, 0], [10, 1]],
  [1, [1, 1]],
  [1, [6, 2], [8, 3], [7, 4]],
  [1, [6, 0], [5, 1], [8, 2]],
  [0, [1, 1]],
]
const WORDS: Word[] = FILE.flatMap(([indent, ...words], line) => {
  let x = -W / 2 + 0.52 + indent * 0.34
  return words.map(([length, c], k) => {
    const w = length * CHAR
    const at = { x: x + w / 2, y: H / 2 - 0.3 - line * LINE, w, c, line, k }
    x += w + 0.1
    return at
  })
})
/** What was there from the start. The rest is typed while the visitor watches. */
const FIRST = WORDS.findIndex((w) => w.line === 6)
const BACK = 5

/** Which words another cursor passes, one after another. */
const TRAIL = WORDS.filter((w) => w.line >= 2 && w.line <= 8)

const pose = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1 }
type Pose = typeof pose
const v = new THREE.Vector3()
const euler = new THREE.Euler(0, 0, 0, "YXZ")
const spare = new THREE.Quaternion()

const CURSORS = ["#ff5d7a", "#35c9b0", "#ffb020"].map(rgb)

export default class MindLink implements Tale {
  readonly set = new Stage(8)
  readonly shots = [
    { look: [0, 0.75, 0], yaw: -0.5, tip: 0.5, wide: 3.1, high: 2.2 },
    { look: [0, 1.85, -0.5], yaw: -0.16, tip: 0.3, wide: 4.4, high: 2.9 },
    { look: [0, 0.8, 0], yaw: 0.45, tip: 0.55, wide: 3, high: 2.2 },
    { look: [-0.15, 2.45, -0.9], yaw: -0.4, tip: 0.17, wide: 3.7, high: 3.0 },
  ] as const
  private boards: Many
  private words: Many
  private carets: Many
  private names: Sign
  private restored: Sign
  /** Where the followed cursor is, in the world. */
  private lead = new THREE.Vector3()

  constructor() {
    const { set } = this
    set.ground(-0.02)
    const box = block()
    this.boards = new Many(set, box, 1 + BACK + 2, {
      round: 0.06,
      paint: /* glsl */ `
  shine = .6;
  glow = vec3(0.);
  if (vFace.z > .5) {
    // Numbers down the side, a bar over the top and faint rows.
    vec2 p = vLocal.xy;
    float row = (${(H / 2 - 0.3).toFixed(3)} - p.y) / ${LINE} + .5;
    float number = step(abs(p.x + ${(W / 2 - 0.2).toFixed(3)}), .055) * step(abs(fract(row) - .5), .16) * step(0., row) * step(row, 12.);
    float edge = smoothstep(.012, 0., abs(p.x + ${(W / 2 - 0.36).toFixed(3)}));
    colour = mix(colour, vec3(.75, .35, .45), number * .55 + edge * .25);
    glow = vTint.rgb * vTint.a;
  }`,
    })
    this.words = new Many(set, box, WORDS.length * (1 + BACK + 2), { round: 0.045, paint: "shine = .7;" })
    this.carets = new Many(set, box, 18, { round: 0.02, paint: "shine = .4;" })
    this.names = new Sign(set, ["Following"], { w: 1.05, h: 0.32, size: 104, paper: "#35c9b0", ink: "#06231f" })
    this.restored = new Sign(set, ["Restored"], { w: 1.35, h: 0.42, size: 104, paper: "#7a1f41", ink: "#ffe7df" })
  }

  /** Where screen `i` is: the file itself, two teammates' screens, or one of its older versions. */
  private board(i: number, one: number, two: number, three: number, out: Pose) {
    const apart = ease(one, 0, 0.26) * (1 - ease(two, 0, 0.2))
    const stand = ease(three, 0.02, 0.26)
    const lean = mix(-1.02, -0.08, stand)
    const low = mix(0.95, 1.82, stand)
    if (i < 3) {
      // Two teammates' screens stand up behind the one lying in front.
      const side = i === 0 ? 0 : i === 1 ? -1 : 1
      out.p.set(side * 2.05 * apart, side ? mix(low - 0.4, 3.0, apart) : low, side ? mix(-0.3, -1.75, apart) : 0.3 * apart)
      out.q.setFromEuler(euler.set(side ? mix(lean, -0.2, apart) : lean, -side * 0.24 * apart, 0))
      out.s = side ? Math.max(0.001, ease(apart, 0, 0.7)) * 0.9 : 1
      return
    }
    // One behind another, the oldest furthest away.
    const k = i - 2
    const fan = ease(three, 0.1 + k * 0.02, 0.4 + k * 0.02)
    out.p.set(k * 0.08 * fan, low + k * 0.3 * fan, -k * 0.66 * fan)
    out.q.setFromEuler(euler.set(lean, 0, 0))
    out.s = Math.max(0.001, fan)
  }

  shot({ b, tall }: Beat, out: Aim) {
    // Ride along behind the cursor for the middle of the second part.
    const two = part(1, b)
    const ride = ease(two, 0.08, 0.26) * (1 - ease(part(2, b), 0, 0.2))
    if (ride <= 0) return
    const { lead } = this
    out.x = mix(out.x, lead.x, ride)
    out.y = mix(out.y, lead.y + 0.3, ride)
    out.z = mix(out.z, lead.z, ride)
    // From behind, so that the line it is on runs away into the distance.
    out.yaw = mix(out.yaw, -1.22, ride)
    out.tip = mix(out.tip, 0.44, ride)
    out.wide = mix(out.wide, tall ? 3 : 2.15, ride)
    out.high = mix(out.high, tall ? 2.5 : 1.5, ride)
  }

  update({ b, time }: Beat) {
    const { boards, words, carets, lead } = this
    const [one, two, three] = [part(0, b), part(1, b), part(2, b)]
    const typed = ease(one, 0.26, 0.98) * (WORDS.length - FIRST)

    // Looking back along the versions, choosing one, and bringing it to the front.
    const CHOSEN = 3
    const look = ease(three, 0.42, 0.64) * CHOSEN
    const pull = ease(three, 0.68, 0.94)
    const old = (k: number) => Math.round(WORDS.length * (1 - k * 0.135))

    const trail = ease(two, 0.16, 0.98) * (TRAIL.length - 1)
    const ride = ease(two, 0.06, 0.2) * (1 - ease(three, 0, 0.12))

    for (let i = 0; i < 3 + BACK; i++) {
      this.board(i, one, two, three, pose)
      const k = i < 3 ? 0 : i - 2
      const chosen = k === CHOSEN
      if (chosen) {
        pose.p.x += pull * (0.2 - 0.08 * k) + Math.sin(pull * Math.PI) * 2.9
        pose.p.y += -pull * 0.3 * k + Math.sin(pull * Math.PI) * 0.25
        pose.p.z += pull * (0.66 * k + 0.7)
        pose.q.multiply(spare.setFromEuler(euler.set(0, Math.sin(pull * Math.PI) * -0.5, 0)))
      }
      const lit = three > 0.4 ? Math.max(0, 1 - Math.abs(look - k)) * (1 - pull) + (chosen ? pull : 0) : 0
      const shown = i < 3 ? (i === 0 ? true : one > 0 && two < 0.24) : three > 0.08
      if (!shown) {
        boards.hide(i)
        for (let j = 0; j < WORDS.length; j++) words.hide(i * WORDS.length + j)
        continue
      }
      const { s } = pose
      boards.place(i, pose.p.x, pose.p.y, pose.p.z).size(i, W * s, H * s, 0.13 * s).face(i, pose.q).tint(i, tint.copy(BOARD).lerp(LIT, lit), lit * 0.35)
      const until = i < 3 ? (one >= 1 ? WORDS.length : FIRST + typed) : old(k)
      WORDS.forEach((w, j) => {
        const n = i * WORDS.length + j
        const come = Math.min(1, Math.max(0, until - j))
        if (come <= 0) return void words.hide(n)
        // A word falls the last bit of the way, and gives a little when somebody passes over it.
        const drop = i < 3 && j >= FIRST ? (1 - come) ** 2 * 0.9 : 0
        const near = i === 0 && ride > 0 && TRAIL[Math.round(trail)] === w ? ride : 0
        const thick = 0.1 + 0.05 * chance(j) + near * 0.06
        v.set(w.x, w.y, 0.065 + thick / 2 + drop).multiplyScalar(s).applyQuaternion(pose.q).add(pose.p)
        const grow = Math.min(1, come * 2)
        words.place(n, v.x, v.y, v.z).size(n, w.w * s * grow, 0.155 * s, thick * s).face(n, pose.q).tint(n, COLOURS[w.c], 0.06 + near * 0.5 + (i < 3 && j >= FIRST && come < 1 ? 0.5 : 0) + lit * 0.12)
      })
    }

    // The cursors: a bar in the text with a flag on top.
    const blink = Math.sin(time * 5) > -0.3 ? 1 : 0
    let n = 0
    const caret = (i: number, at: Word, along: number, tint: THREE.Color, on: number, track = false) => {
      this.board(i, one, two, three, pose)
      const { s } = pose
      const x = at.x - at.w / 2 + at.w * along + 0.05
      for (const [dx, y, w, h, z, d] of [
        [0, 0, 0.035, 0.24, 0.2, 0.3],
        [0.1, 0.0, 0.2, 0.13, 0.42, 0.13],
      ]) {
        v.set(x + dx, at.y + y, 0.05 + z).multiplyScalar(s).applyQuaternion(pose.q).add(pose.p)
        if (on > 0) carets.place(n, v.x, v.y, v.z).size(n, w * s * on, h * s * on, d * s * on).face(n, pose.q).tint(n, tint, 0.5)
        else carets.hide(n)
        if (track) lead.copy(v)
        n++
      }
    }
    const last = Math.min(WORDS.length - 1, Math.floor(FIRST + typed))
    const typing = one > 0.26 ? WORDS[last] : WORDS[FIRST - 1]
    const along = one > 0.26 && one < 0.98 ? (FIRST + typed) % 1 : 1
    const gone = 1 - ease(three, 0, 0.12)
    for (let i = 0; i < 3; i++) {
      const on = (i === 0 ? 1 : one > 0.05 && two < 0.2 ? 1 : 0) * gone
      caret(i, typing, along, CURSORS[0], on * (one > 0.26 && one < 0.98 ? 1 : 0.4 + 0.6 * blink))
      // Someone else is reading further up, and moves along when they are followed.
      const [j, f] = [Math.min(TRAIL.length - 2, Math.floor(trail)), Math.min(1, trail - Math.min(TRAIL.length - 2, Math.floor(trail)))]
      const [from, to] = [TRAIL[j], TRAIL[j + 1]]
      const step = ease(f, 0.15, 0.85)
      caret(i, { ...from, x: mix(from.x, to.x, step), y: mix(from.y, to.y, step), w: mix(from.w, to.w, step) }, 1, CURSORS[1], on, i === 0)
      caret(i, WORDS[5 + (Math.floor(time * 0.4) % 4)], 1, CURSORS[2], on * (0.3 + 0.7 * (1 - ride)))
    }
    boards.flush()
    words.flush()
    carets.flush()
    this.names.show(pop(two, 0.14, 0.24) * gone * 0.62, lead.x, lead.y + 0.36, lead.z)
    this.restored.show(pop(three, 0.9, 1), 0.2, 3.95, 0.8)
  }
}
const tint = new THREE.Color()
const BOARD = rgb("#4a1530")
const LIT = rgb("#8a2a55")
