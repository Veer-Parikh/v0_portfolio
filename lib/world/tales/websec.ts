import * as THREE from "three"
import { chance, mix } from "../math"
import { block, ease, Many, part, pop, rgb, Sign, span, Stage, strand, type Beat, type Spot, type Tale } from "./set"

/*
 * WebSec Advisor. A padlock made of pages. A question opens it, a document you bring becomes part of
 * it, and every line of the answer stays tied to the page it came from.
 */

const INK = rgb("#163b41")
const PAPER = [rgb("#f2fbf6"), rgb("#dff3ea")]
const COVER = rgb("#1f7f78")
const OWN = rgb("#ffb36b")
const TIE = rgb("#ff6242")

const SHEETS = 21
const [WIDE, DEEP] = [2.5, 1.15]
const THICK = 0.128
/** Which of them come from the visitor's own document, and join later. */
const MINE = [3, 7, 10, 14, 18]
/** The pages that fit the question best, and later the sources of the answer. */
const BEST = [5, 11, 16]
const SOURCE = [16, 14, 11, 5]
const LEFT = -0.9

/** The bow of the lock: up one side, round and down the other. */
class Bow extends THREE.Curve<THREE.Vector3> {
  constructor() {
    super()
  }
  getPoint(t: number, out = new THREE.Vector3()) {
    const [r, leg] = [0.74, 0.85]
    const long = leg * 2 + Math.PI * r
    const s = t * long
    if (s < leg) return out.set(-r, s, 0)
    if (s > long - leg) return out.set(r, long - s, 0)
    const a = Math.PI - (s - leg) / r
    return out.set(Math.cos(a) * r, leg + Math.sin(a) * r, 0)
  }
}

export default class WebSec implements Tale {
  readonly set = new Stage(6.5)
  readonly shots = [
    { look: [LEFT, 1.75, 0], yaw: 0.42, tip: 0.17, wide: 2.8, high: 2.3 },
    { look: [LEFT + 0.35, 2.2, 0.3], yaw: 0.36, tip: 0.3, wide: 3, high: 2.7 },
    { look: [LEFT + 0.3, 2.25, 0.2], yaw: -0.4, tip: 0.24, wide: 3.1, high: 2.9 },
    { look: [0.35, 2.15, 0.3], yaw: 0.16, tip: 0.2, wide: 3.6, high: 3 },
  ] as const
  private sheets: Many
  private bow: THREE.Mesh
  private question: Sign
  private strips: Many
  private card: THREE.Mesh
  private lines: Many
  private ties: Many

  constructor() {
    const { set } = this
    set.ground(0)
    const box = block()
    this.sheets = new Many(set, box, SHEETS, {
      round: 0.03,
      paint: /* glsl */ `
  // The keyhole goes right through the stack, so it comes apart with it. The page knows its own height in it.
  float mark = fract(vTint.a * .5) * 2.;
  float rest = floor(vTint.a * .5) * .01;
  shine = .45;
  glow = vec3(0.);
  vec2 k = vec2(vLocal.x, rest + vLocal.y);
  float hole = max(step(length(k - vec2(0., 1.22)), .23), step(abs(k.x), .1 + (1.2 - k.y) * .09) * step(.52, k.y) * step(k.y, 1.2));
  if (vFace.z > .5) {
    colour *= .82 + .18 * step(.3, fract(vLocal.y * 34.));
    colour = mix(colour, vec3(.01, .035, .04), hole);
    shine *= 1. - hole;
  }
  if (vFace.y > .5) {
    // Writing on the page, and a mark over what was looked for.
    vec2 p = vec2(vLocal.x, vLocal.z);
    float row = floor((p.y + .5) * 8.);
    float line = step(abs(fract((p.y + .5) * 8.) - .5), .16) * step(abs(p.x), 1.02 - .4 * hash(vec2(row, rest)) * step(.6, hash(vec2(row, rest + 1.)))) * step(.07, fract(p.x * 3.3 + hash(vec2(row, 4.)))) * step(0., row) * step(row, 7.);
    float on = step(5., row) * step(row, 6.) * step(abs(p.x), 1.06) * mark;
    colour = mix(colour, vec3(1., .42, .16), on);
    colour = mix(colour, vec3(.05, .17, .18), line * .7);
    glow = colour * on * .35;
  }
  glow += vTint.rgb * mark * .1;`,
    })
    this.bow = set.mesh(new THREE.TubeGeometry(new Bow(), 72, 0.17, 18), { paint: "colour = vec3(.05, .13, .145); shine = 3.2; rough = .06;" })
    this.question = new Sign(set, ["How do I stop SQL injection?"], { w: 3.1, h: 0.54, size: 92, paper: "#163b41", ink: "#bcf5f1" })
    this.strips = new Many(set, box, MINE.length, {
      round: 0.02,
      paint: /* glsl */ `
  shine = .4;
  glow = colour * .1;
  if (vFace.z > .5) {
    vec2 p = vLocal.xy;
    float row = floor((p.y + .22) * 9.);
    float line = step(abs(fract((p.y + .22) * 9.) - .5), .17) * step(abs(p.x), .78 - .3 * hash(vec2(row, vTint.a * 7.))) * step(abs(p.y), .19);
    colour = mix(colour, vec3(.35, .13, .03), line * .8);
  }`,
    })
    this.card = set.mesh(new THREE.BoxGeometry(2.35, 1.9, 0.06), { paint: "colour = vec3(.95, 1., .98); glow = colour * .1; shine = .4;" })
    this.lines = new Many(set, box, SOURCE.length * 2, { round: 0.03, paint: "shine = .3;" })
    this.ties = new Many(set, box, SOURCE.length * 22, { round: 0.02, airy: true, paint: "shine = 0.;" })
  }

  update({ b, time }: Beat) {
    const { set, sheets, bow, strips, card, lines, ties } = this
    const [one, two, three] = [part(0, b), part(1, b), part(2, b)]

    // The question goes in like a key.
    const turn = ease(one, 0.2, 0.36)
    this.question.show(pop(one, 0, 0.1) * (1 - ease(one, 0.3, 0.37)) * mix(1, 0.34, ease(one, 0.24, 0.36)), mix(LEFT + 0.5, LEFT, turn), mix(2.6, 1.15, turn), mix(1.7, 0.85, turn))

    const open = ease(one, 0.38, 0.5)
    const spread = mix(ease(one, 0.5, 0.74), 0.8, ease(three, 0, 0.2))
    let y = 0
    const top: number[] = []
    for (let i = 0; i < SHEETS; i++) {
      const own = MINE.indexOf(i)
      const slot = own < 0 ? 1 : ease(two, 0.44 + own * 0.07, 0.62 + own * 0.07)
      const seen = own < 0 ? 1 : ease(two, 0.6 + own * 0.07, 0.62 + own * 0.07)
      const found = BEST.indexOf(i)
      const forward = found < 0 ? 0 : ease(one, 0.66 + found * 0.08, 0.84 + found * 0.08) * (1 - ease(two, 0, 0.2))
      const cited = SOURCE.indexOf(i)
      const pulled = cited < 0 ? 0 : ease(three, 0.12 + cited * 0.15, 0.3 + cited * 0.15)
      const out = Math.max(forward, pulled * 0.72)
      const gap = spread * (0.045 + Math.max(out, 0) * 0.12)
      y += (gap + THICK / 2) * slot
      const sway = spread * 0.05 * Math.sin(time * 0.7 + i * 0.5)
      const twist = spread * (chance(i) - 0.5) * 0.16 * (1 - out)
      sheets.place(i, LEFT + sway * 0.4, y, out * 0.85).turn(i, 0, twist, 0)
      if (seen > 0) sheets.size(i, WIDE, THICK * 0.94, DEEP)
      else sheets.hide(i)
      top.push(y)
      // The height it has in the closed lock travels with it, together with how brightly it is marked.
      const closed = (i - MINE.filter((m) => m < i).length + 0.5) * THICK
      const tint = own >= 0 ? OWN : i === 0 || i === 6 || i === 12 || i === SHEETS - 1 ? COVER : PAPER[i % 2]
      sheets.tint(i, tint, Math.round(closed * 100) * 2 + Math.min(0.98, out))
      y += (THICK / 2) * slot
    }
    sheets.flush()
    bow.position.set(LEFT, y - 0.42 + open * 0.34, 0)
    // It lets go on one side and swings round the other.
    const swing = ease(one, 0.44, 0.6) * 0.75
    bow.position.x = LEFT - 0.74 + Math.cos(swing) * 0.74
    bow.position.z = Math.sin(swing) * 0.74
    bow.rotation.y = -swing

    // The visitor's document comes down, is cut into passages, and each finds its place.
    MINE.forEach((slot, k) => {
      const come = ease(two, 0, 0.24)
      const cut = ease(two, 0.26, 0.4)
      const go = ease(two, 0.4 + k * 0.07, 0.62 + k * 0.07)
      const x = LEFT + 2.45
      const from = 1.45 + k * (0.44 + cut * 0.14) + (1 - come) * 3.4
      strips.place(k, mix(x + cut * (k % 2 ? 0.12 : -0.12), LEFT, go), mix(from, top[slot], go) + Math.sin(go * Math.PI) * 0.35, mix(0.5, 0, go) + Math.sin(go * Math.PI) * 1.1)
      strips.turn(k, -go * Math.PI * 0.5, (1 - go) * -0.3, 0)
      if (two > 0 && go < 1) strips.size(k, mix(1.8, WIDE, go), mix(0.44, DEEP, go), mix(0.05, THICK, go)).tint(k, OWN, k / 7)
      else strips.hide(k)
    })
    strips.mesh.visible = two > 0 && two < 1
    strips.flush()

    // The answer, and a tie from each line to its page.
    const up = ease(three, 0, 0.18)
    card.visible = up > 0
    card.position.set(LEFT + 3.0, 2.35 + Math.sin(time * 0.8) * 0.025, 0.7)
    card.rotation.set(-set.tip * 0.6, set.yaw * 0.7, 0, "YXZ")
    card.scale.setScalar(Math.max(0.001, up))
    card.updateMatrixWorld()
    SOURCE.forEach((s, i) => {
      const t = ease(three, 0.12 + i * 0.15, 0.32 + i * 0.15)
      const w = [1.5, 1.24, 1.6, 0.95][i]
      const put = (n: number, x: number, wide: number, tint: THREE.Color, glow: number) => {
        at.set(x, 0.62 - i * 0.41, 0.05)
        card.localToWorld(at)
        set.floor.worldToLocal(at)
        if (t > 0) lines.place(n, at.x, at.y, at.z).size(n, wide, 0.13, 0.05).turn(n, -set.tip * 0.6, set.yaw * 0.7, 0).tint(n, tint, glow)
        else lines.hide(n)
        return at
      }
      put(i * 2 + 1, -0.72 + (w * t) / 2, w * t, INK, 0)
      const dot = put(i * 2, -0.94, 0.16, TIE, 0.4)
      const end: Spot = [dot.x, dot.y, dot.z]
      strand(ties, i * 22, 22, end, [LEFT + WIDE / 2 - 0.12, top[s] + 0.02, 0.62 + 0.4], 0.12 + i * 0.03, span(three, 0.16 + i * 0.15, 0.34 + i * 0.15), 0.026, TIE, 0.6)
    })
    lines.mesh.visible = ties.mesh.visible = up > 0
    lines.flush()
    ties.flush()
  }
}
const at = new THREE.Vector3()
