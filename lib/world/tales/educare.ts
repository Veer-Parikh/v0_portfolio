import * as THREE from "three"
import { mix } from "../math"
import { block, ease, Many, part, pop, rgb, Sign, span, Stage, strand, type Beat, type Spot, type Tale } from "./set"

/*
 * EduCare. A desk with the class's own book on it. Answers lift off its page, a flashcard bounces
 * away in longer and longer leaps, and the shortest pencils get the next quiz.
 */

const INK = rgb("#543e22")
const MARK = rgb("#ff8a3c")
const CREAM = "vec3(.9, .85, .72)"
const PAGE = 2.3
const DEEP = 3.1

/** Height of an open page, from the spine to its outer edge. */
const page = (u: number) => 0.1 + 0.27 * (1 - Math.exp(-7 * u)) * (1 - 0.62 * u * u)
function leaves(side: 1 | -1) {
  const shape = new THREE.Shape()
  shape.moveTo(0, 0)
  for (let i = 0; i <= 28; i++) shape.lineTo((side * i * PAGE) / 28, page(i / 28))
  shape.lineTo(side * PAGE, 0)
  shape.closePath()
  return new THREE.ExtrudeGeometry(shape, { depth: DEEP, bevelEnabled: false, curveSegments: 1 }).translate(0, 0, -DEEP / 2)
}

/** The lines of the answer, and where on the page each was found. */
const FOUND = [
  { x: -1.4, z: -0.72, w: 1.1 },
  { x: 1.25, z: -0.24, w: 1.3 },
  { x: -1.3, z: 0.72, w: 1.3 },
]

/** Days from one review to the next: the wait grows each time. Every tile is a day. */
const DAYS = 28
const LANDS = [0, 2, 6, 13, 27]
const tileX = (d: number) => (d - (DAYS - 1) / 2) * 0.33

const LONG = [1.95, 1.1, 2.1, 0.7, 1.75, 0.9, 2.05]
/** Each quiz goes to whichever topic is weakest by then. */
const QUIZZES = (() => {
  const now = [...LONG]
  return Array.from({ length: 11 }, () => {
    const i = now.indexOf(Math.min(...now))
    now[i] += 0.32
    return i
  })
})()

export default class EduCare implements Tale {
  readonly set = new Stage(7)
  readonly shots = [
    { look: [0, 0.35, 0], yaw: 0.42, tip: 0.56, wide: 4.3, high: 2.7 },
    { look: [0, 1.15, -0.1], yaw: 0.2, tip: 0.38, wide: 3.9, high: 2.6 },
    { look: [0, 0.8, 0.5], yaw: -0.22, tip: 0.4, wide: 5.5, high: 2.9 },
    { look: [0, 0.95, 0.5], yaw: 0.16, tip: 0.24, wide: 4.1, high: 2.4 },
  ] as const
  private book = new THREE.Group()
  private u = { uFound: { value: 0 } }
  private desk: Many
  private lines: Many
  private threads: Many
  private card: THREE.Mesh
  private question: Sign
  private days: Many
  private flash: THREE.Mesh
  private bodies: Many
  private tips: Many
  private sheets: Many

  constructor() {
    const { set, u } = this
    set.ground(-0.36)
    const box = block()
    const desk = (this.desk = new Many(set, box, 1, {
      round: 0.09,
      tools: "float wood(vec2 p) { vec2 i = floor(p); return hash(i); }",
      paint: /* glsl */ `
  float ring = sin(vLocal.z * 9. + sin(vLocal.x * .9) * 1.6 + sin(vLocal.x * 2.3 + vLocal.z * 3.) * .5);
  colour *= .9 + .13 * ring + .05 * sin(vLocal.z * 60. + vLocal.x * 2.);
  glow = vec3(0.);
  shine = .7;`,
    }))
    desk.tint(0, rgb("#c98f4e"))

    set.floor.add(this.book)
    const cover = new Many(set, box, 1, { round: 0.04 })
    cover.place(0, 0, 0.03, 0).size(0, PAGE * 2 + 0.24, 0.07, DEEP + 0.22).tint(0, rgb("#d4502e")).flush()
    this.book.add(cover.mesh)
    for (const side of [1, -1] as const) {
      const mesh = set.mesh(leaves(side), {
        uniforms: { ...u, uAt: { value: FOUND.map(({ x, z, w }) => new THREE.Vector3(x, z, w / 2)) } },
        tools: "uniform float uFound;\nuniform vec3 uAt[3];",
        paint: /* glsl */ `
  shine = .25;
  colour = ${CREAM} * (.86 + .14 * step(.35, fract(vLocal.y * 42.)));
  if (vFace.y > .4) {
    vec2 p = vec2(abs(vLocal.x), vLocal.z);
    // Printed lines, ragged at the end, with a picture on one of the pages.
    float row = floor((p.y + 1.3) / .24);
    float inRow = abs(fract((p.y + 1.3) / .24) - .5);
    float ends = 2.02 - .5 * hash(vec2(row, sign(vLocal.x))) * step(.6, hash(vec2(row, 3.)));
    float word = step(.09, abs(fract(p.x * (2.6 + hash(vec2(row, 7.))) + hash(vec2(row, 1.))) - .02));
    float line = step(inRow, .15) * step(.34, p.x) * step(p.x, ends) * word * step(0., row) * step(row, 10.);
    colour = ${CREAM};
    vec2 pic = p - vec2(1.2, .86);
    float frame = step(vLocal.x, 0.) * 0. + step(0., vLocal.x) * step(abs(pic.x), .84) * step(abs(pic.y), .42);
    vec3 leaf = mix(vec3(.62, .82, .66), vec3(.15, .45, .24), smoothstep(.02, -.02, length(pic * vec2(.7, 1.5) + vec2(0., .12 * sin(pic.x * 4.))) - .34));
    colour = mix(mix(colour, vec3(.3, .2, .1), line * .75), leaf, frame);
    for (int i = 0; i < 3; i++) {
      vec2 d = abs(vLocal.xz - uAt[i].xy) - vec2(uAt[i].z + .08, .1);
      float on = step(max(d.x, d.y), 0.) * smoothstep(float(i) * .2, float(i) * .2 + .4, uFound);
      colour = mix(colour, vec3(1., .72, .1) * mix(1., .45, line), on);
    }
  }`,
      })
      this.book.add(mesh)
    }

    this.lines = new Many(set, box, 3, { round: 0.03, paint: "shine = .4; glow = colour * .25;" })
    this.threads = new Many(set, box, 60, { round: 0.02, airy: true, paint: "shine = 0.;" })
    this.card = set.mesh(new THREE.BoxGeometry(2.5, 1.35, 0.05), { paint: "colour = vec3(1., .985, .95); glow = colour * .12; shine = .4;" })
    this.question = new Sign(set, ["How do plants make food?"], { w: 2.9, h: 0.52, size: 92, paper: "#543e22", ink: "#fff0ab" })
    this.days = new Many(set, box, DAYS, { round: 0.04, paint: "shine = .4;" })
    this.flash = set.mesh(new THREE.BoxGeometry(1.05, 0.68, 0.04), {
      paint: /* glsl */ `
  colour = vFace.z > .5 ? vec3(1., .985, .95) : vec3(.93, .3, .13);
  if (abs(vFace.z) > .5) {
    vec2 p = vLocal.xy;
    float bar = step(abs(p.y - .08), .03) * step(abs(p.x), .27) + step(abs(p.y + .06), .03) * step(abs(p.x + .06), .21);
    colour = mix(colour, vFace.z > .5 ? vec3(.3, .2, .1) : vec3(1., .85, .6), clamp(bar, 0., 1.));
  }
  glow = colour * .12;`,
    })
    const hex = new THREE.CylinderGeometry(0.5, 0.5, 1, 6)
    this.bodies = new Many(set, hex, LONG.length * 2, { paint: "shine = .9;" })
    this.tips = new Many(set, new THREE.ConeGeometry(0.5, 1, 24), LONG.length, { paint: "colour = mix(vec3(.9, .66, .4), vec3(.09, .06, .05), smoothstep(.2, .24, vLocal.y / vSize.y)); glow = vec3(0.); shine = .3;" })
    this.sheets = new Many(set, box, QUIZZES.length, { round: 0.01, paint: "if (vFace.z > .5) { vec2 p = vLocal.xy / vSize.xy; float row = fract(p.y * 4.); colour = mix(colour, vec3(.35, .23, .12), step(abs(row - .5), .13) * step(abs(p.x - .1), .26) * step(abs(p.y), .4)); colour = mix(colour, vec3(1., .4, .12), step(abs(row - .5), .22) * step(abs(p.x + .32), .06) * step(abs(p.y), .4)); } glow = colour * .15; shine = .3;" })
  }

  update({ b, time }: Beat) {
    const { set, u, book, lines, threads, card, days, flash } = this
    const [one, two, three] = [part(0, b), part(1, b), part(2, b)]

    // The desk is only as big as what is on it.
    const wide = mix(mix(6.3, 10.2, ease(two, 0, 0.24)), 7.4, ease(three, 0, 0.24))
    const deep = mix(mix(4.4, 5.4, ease(two, 0, 0.24)), 4.6, ease(three, 0, 0.24))
    this.desk.place(0, 0, -0.18, mix(0, 0.2, ease(two, 0, 0.24))).size(0, wide, 0.36, deep).flush()

    // The book makes room at the back of the desk for what comes after the answer.
    const aside = ease(two, 0, 0.26)
    book.position.set(0, 0, -1.35 * aside)
    book.scale.setScalar(1 - 0.42 * aside)

    this.question.show(pop(one, 0, 0.09) * (1 - ease(two, 0, 0.12)), 0, mix(1.4, 2.95, ease(one, 0.12, 0.34)) + Math.sin(time) * 0.02, -0.55)
    u.uFound.value = ease(one, 0.16, 0.4) * (1 - ease(two, 0, 0.15))
    const up = ease(one, 0.3, 0.5)
    const away = ease(two, 0, 0.18)
    card.visible = up > 0 && away < 1
    card.position.set(0.1, mix(0.5, 1.9, up) + Math.sin(time * 0.8) * 0.02, -0.5)
    card.rotation.set(-set.tip * 0.7, set.yaw, 0, "YXZ")
    card.scale.setScalar(Math.max(0.001, up * (1 - away)))
    card.updateMatrixWorld()
    FOUND.forEach(({ x, z, w }, i) => {
      const t = ease(one, 0.44 + i * 0.11, 0.7 + i * 0.11)
      const y = page(Math.abs(x) / PAGE) + 0.02
      at.set(-0.95 + w * 0.42 + (i === 1 ? 0.04 : 0), 0.34 - i * 0.34, 0.05)
      card.localToWorld(at)
      set.floor.worldToLocal(at)
      const swing = Math.sin(t * Math.PI)
      lines.place(i, mix(x, at.x, t), mix(y, at.y, t) + swing * 0.35, mix(z, at.z, t) + swing * 0.5)
      lines.turn(i, mix(-Math.PI / 2, -set.tip * 0.7, t), mix(0, set.yaw, t), 0)
      if (one > 0.4 && away < 1) lines.size(i, w * mix(1, 0.86, t) * (1 - away), 0.13 * (1 - away), 0.035).tint(i, tint.copy(INK).lerp(MARK, 0.55 + 0.45 * swing))
      else lines.hide(i)
      const end: Spot = [mix(x, at.x, t) - w * 0.43 * t, mix(y, at.y, t) + swing * 0.35, mix(z, at.z, t) + swing * 0.5]
      strand(threads, i * 20, 20, [x, y, z], end, 0.12 * t, t > 0 && away < 1 ? 1 - away : 0, 0.022, MARK, 0.5)
    })
    lines.flush()
    threads.flush()

    // Every tile is a day. The card comes back after a longer wait each time.
    const laid = ease(two, 0.06, 0.3)
    const lifted = ease(three, 0, 0.16)
    const bounce = span(two, 0.28, 0.96) * (LANDS.length - 1)
    const leg = Math.min(LANDS.length - 2, Math.floor(bounce))
    const v = bounce - leg
    for (let d = 0; d < DAYS; d++) {
      const come = ease(laid, d / DAYS / 1.6, d / DAYS / 1.6 + 0.375) * (1 - lifted)
      const landed = LANDS.findIndex((l, k) => l === d && (bounce >= k || (k === 0 && two > 0.26)))
      const since = landed < 0 ? 0 : Math.max(0, 1 - Math.abs(bounce - landed) * 3)
      days.place(d, tileX(d), 0.05 - since * 0.03, 1.5).turn(d, 0, 0, 0)
      if (come > 0) days.size(d, 0.29 * come, 0.1, 0.62 * come).tint(d, landed < 0 ? CREAMY : MARK, landed < 0 ? 0 : 0.25)
      else days.hide(d)
    }
    days.flush()
    const [p0, p1] = [tileX(LANDS[leg]), tileX(LANDS[leg + 1])]
    const drop = ease(two, 0.12, 0.28)
    flash.visible = two > 0.12 && lifted < 1
    const hop = 4 * v * (1 - v) * (0.6 + leg * 0.56)
    flash.position.set(mix(p0, p1, v), 0.48 + hop + (1 - drop) * 2.4, 1.5)
    flash.rotation.set(-0.12, set.yaw * 0.6 + (v > 0 && v < 1 ? v * Math.PI * 2 : 0), Math.sin(v * Math.PI * 2) * 0.22)
    flash.scale.setScalar(Math.max(0.001, (1 - lifted) * Math.min(1, drop * 3)))

    // Quizzes go to the weakest topic of the moment, until none is far behind.
    const now = [...LONG]
    const { bodies, tips, sheets } = this
    const rise = ease(three, 0.04, 0.26)
    QUIZZES.forEach((i, k) => {
      const start = 0.28 + k * 0.054
      const t = ease(three, start, start + 0.13)
      const before = now[i]
      now[i] += 0.32 * ease(three, start + 0.11, start + 0.17)
      const x = (i - (LONG.length - 1) / 2) * 0.86
      sheets.place(k, mix(0, x, t), mix(0.4, before + 0.5, t) + Math.sin(t * Math.PI) * 0.9, mix(-1.2, 1.1, t)).turn(k, -0.2 - (1 - t) * 1.2, (1 - t) * 3, 0)
      const size = t <= 0 ? 0 : 1 - ease(three, start + 0.12, start + 0.17)
      if (size > 0) sheets.size(k, 0.46 * size, 0.6 * size, 0.025).tint(k, WHITE)
      else sheets.hide(k)
    })
    LONG.forEach((_, i) => {
      const long = now[i] * rise
      const x = (i - (LONG.length - 1) / 2) * 0.86
      const weak = 1 - ease(now[i], 1.2, 1.75)
      bodies.place(i * 2, x, long / 2 + 0.14, 1.1).size(i * 2, 0.4, Math.max(0.001, long), 0.4).tint(i * 2, tint.copy(YELLOW).lerp(RED, weak))
      bodies.place(i * 2 + 1, x, 0.07, 1.1).size(i * 2 + 1, 0.42 * rise, 0.14, 0.42 * rise).tint(i * 2 + 1, PINK)
      tips.place(i, x, long + 0.14 + 0.2, 1.1).size(i, 0.38 * rise, 0.4 * rise, 0.38 * rise).tint(i, YELLOW)
    })
    for (const many of [bodies, tips, sheets]) {
      many.mesh.visible = three > 0.04
      many.flush()
    }
  }
}
const at = new THREE.Vector3()
const tint = new THREE.Color()
const CREAMY = rgb("#fff6dc")
const WHITE = rgb("#fffaf0")
const YELLOW = rgb("#f4b52e")
const RED = rgb("#e2502b")
const PINK = rgb("#f08a8a")
