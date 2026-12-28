import * as THREE from "three"
import { chance, mix } from "../math"
import { block, ease, Many, part, pop, rgb, Sign, span, Stage, strand, words, type Beat, type Spot, type Tale } from "./set"

/*
 * IMS. Thirty-six pieces tell all of it. They stand up as a giant barcode whose bars are the stock,
 * turn into the boxes of an order, and end as a chart that goes on past today.
 */

const COUNT = 36
const DARK = rgb("#492420")
const BROWN = rgb("#8a4a34")
const CORAL = rgb("#ff5a2c")
const CARD = rgb("#d99a5e")
const PALE = rgb("#ff9a5e")
const AHEAD = rgb("#ff7a42")

/** Widths of the bars and gaps, as on a real barcode: one to three steps each. */
const BARS = (() => {
  const step = 0.07
  let x = 0
  const list = Array.from({ length: COUNT }, (_, i) => {
    const w = step * (1 + Math.floor(chance(i + 2) * 2.4))
    const at = x + w / 2
    x += w + step * (1.2 + Math.floor(chance(i + 50) * 2.3))
    return { x: at, w }
  })
  return list.map((b) => ({ ...b, x: b.x - x / 2 }))
})()
const LOW = 22
const LINE = 0.72
/** How much of each has been sold by the end of the first part. */
const SOLD = BARS.map((_, i) => (i === LOW ? 0.86 : 0.08 + chance(i + 80) * 0.5))
const TALLEST = 3.1

/** Sales over time: a slow rise, with a week's rhythm. The last twelve have not happened yet. */
const PAST = 24
const sales = (i: number) => 0.7 + i * 0.045 + 0.34 * Math.sin(i * 0.9) + 0.22 * Math.sin(i * 0.37 + 1)

export default class Ims implements Tale {
  readonly set = new Stage(7)
  readonly shots = [
    { look: [0, 1.4, 0], yaw: 0.2, tip: 0.13, wide: 4.92, high: 2.5 },
    { look: [0, 1.4, 0.4], yaw: 0.1, tip: 0.13, wide: 5.03, high: 2.5 },
    { look: [0, 0.75, 0], yaw: 0.5, tip: 0.4, wide: 3.5, high: 2.1 },
    { look: [0.1, 1.3, 0], yaw: -0.26, tip: 0.18, wide: 4.4, high: 2.3 },
  ] as const
  private pieces: Many
  private u = { uCrate: { value: 0 }, uFlap: { value: 0 } }
  private digits: THREE.Mesh
  private level: THREE.Mesh
  private beam: THREE.Mesh
  private letter = new THREE.Group()
  private flap: THREE.Mesh
  private low: Sign
  private today: Sign
  private trend: Many
  private floor: THREE.Mesh

  constructor() {
    const { set, u } = this
    set.ground(0)
    const box = block()
    this.pieces = new Many(set, box, COUNT, {
      round: 0.035,
      uniforms: u,
      tools: "uniform float uCrate;",
      paint: /* glsl */ `
  shine = .5;
  // As a box it has tape over the top and a barcode of its own on the front.
  if (uCrate > 0.) {
    vec3 q = vLocal / vSize;
    float tape = step(abs(q.x), .09) * step(.5, abs(vFace.y) + step(.5, abs(vFace.z)) * step(.24, q.y));
    vec3 c = mix(vTint.rgb, vTint.rgb * 1.3 + .05, tape * .7);
    if (vFace.z > .5) {
      vec2 p = (q.xy - vec2(.0, -.12)) / vec2(.6, .34);
      float label = step(abs(p.x), .5) * step(abs(p.y), .5);
      float bars = step(.46, hash(vec2(floor((p.x + .5) * 19.), floor(vTint.a * 64.)))) * step(abs(p.x), .43) * step(abs(p.y), .36);
      c = mix(c, mix(vec3(.96, .93, .88), vec3(.07, .03, .025), bars), label);
    }
    colour = mix(colour, c, uCrate);
  }
  // Dark bars on a light wall, and the other way round with the lights off.
  colour = mix(colour, vec3(1., .6, .31), dusk * (1. - uCrate) * (1. - smoothstep(.12, .45, vTint.r)));
  glow = colour * step(.9, vTint.a) * .5;`,
    })

    // The number under the bars.
    const map = words("5  901234  123457", { size: 74, weight: 500, wide: 1024, high: 96 })
    this.digits = set.mesh(new THREE.PlaneGeometry(6.4, 0.6).rotateX(-Math.PI / 2), {
      airy: true,
      uniforms: { uMap: { value: map } },
      tools: "uniform sampler2D uMap;",
      paint: `alpha = texture2D(uMap, vUv).r; colour = mix(vec3(${DARK.toArray().map((v) => v.toFixed(3))}), vec3(1., .62, .33), dusk); shine = 0.;`,
      options: { transparent: true, depthWrite: false },
    })
    this.digits.position.set(0, 0.012, 0.95)

    // How little is too little.
    this.level = set.mesh(new THREE.PlaneGeometry(1, 0.03), {
      airy: true,
      paint: `colour = vec3(0.); shine = 0.; glow = vec3(1., .16, .05); alpha = step(.42, fract(vUv.x * 46.)) * .95;`,
      options: { transparent: true, depthWrite: false, side: THREE.DoubleSide },
    })
    this.beam = set.mesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0).rotateY(Math.PI / 2), {
      airy: true,
      paint: `colour = vec3(0.); shine = 0.; float edge = smoothstep(.0, .35, vUv.y) * .25 + smoothstep(.97, 1., 1. - vUv.y); glow = vec3(1., .07, .03) * (.35 + edge); alpha = .16 + edge * .5;`,
      options: { transparent: true, depthWrite: false, side: THREE.DoubleSide },
    })
    this.beam.renderOrder = 5

    // The letter, whose flap opens on its way.
    const paper = "vec3(1., .97, .92)"
    set.floor.add(this.letter)
    const envelope = set.mesh(new THREE.BoxGeometry(1.5, 0.96, 0.05), {
      paint: /* glsl */ `
  shine = .3;
  vec2 p = vLocal.xy;
  float fold = min(abs(p.y + .48 - (.75 - abs(p.x)) * .62), 1.);
  colour = ${paper} * (vFace.z > .5 ? mix(.8, 1., smoothstep(0., .02, fold)) : 1.);`,
    })
    const tri = new THREE.BufferGeometry()
    tri.setAttribute("position", new THREE.Float32BufferAttribute([-0.75, 0, 0, 0.75, 0, 0, 0, -0.56, 0], 3))
    tri.setAttribute("normal", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3))
    tri.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2))
    this.flap = set.mesh(tri, { paint: "shine = .3; colour = vec3(1., .42, .22);", options: { side: THREE.DoubleSide } })
    this.flap.position.set(0, 0.48, 0.03)
    this.letter.add(envelope, this.flap)
    this.low = new Sign(set, ["Running low"], { w: 1.7, h: 0.5, size: 92, paper: "#ff5a2c", ink: "#ffffff" })
    this.today = new Sign(set, ["Today"], { w: 1.1, h: 0.42, size: 150 })
    this.trend = new Many(set, box, 70, { round: 0.02, paint: "shine = .4;" })
    this.floor = set.mesh(new THREE.BoxGeometry(5.1, 0.12, 2.9), { paint: "colour = vec3(.36, .15, .09); shine = .3; if (vFace.y > .5) colour *= .8 + .35 * step(.12, fract(vLocal.x * 1.9));" })
  }

  update({ b, time }: Beat) {
    const { pieces, u } = this
    const [one, two, three] = [part(0, b), part(1, b), part(2, b)]
    const crate = ease(two, 0, 0.28)
    const chart = ease(three, 0.04, 0.46)
    u.uCrate.value = b < 2 ? ease(two, 0.12, 0.3) : 1 - ease(three, 0.04, 0.26)

    // Before anything happens, a scanner idles over the bars.
    const idle = (Math.sin(time * 0.6) * 0.5 + 0.5) * 7.4 - 3.7
    const scan = span(two, 0.36, 0.66)
    const reading = scan > 0 && scan < 1
    const beamAt = reading ? mix(-3.2, 3.2, scan) : idle
    const show = reading ? 1 : b < 0.12 ? 1 - ease(b, 0.02, 0.12) : 0
    this.beam.visible = show > 0
    this.beam.position.set(beamAt, 0, 0)
    this.beam.scale.set(1, (reading ? 1.7 : TALLEST + 0.2) * show, reading ? 3.1 : 1.1)
    const stack = ease(two, 0.7, 1)

    for (let i = 0; i < COUNT; i++) {
      const bar = BARS[i]
      const late = chance(i + 7) * 0.12
      // Stock goes down as it is sold, in small steps.
      const sold = ease(one, 0.02 + late, 0.52 + late) * SOLD[i]
      const steps = Math.round(sold * 22) / 22
      const low = i === LOW
      const h = TALLEST * (1 - mix(steps, sold, 0.25)) + (b < 0.1 ? Math.max(0, 1 - Math.abs(beamAt - bar.x) * 3) * 0.12 * show : 0)
      // Boxes of one order: first in rows to be read, then packed close together.
      const [c, r] = [i % 9, Math.floor(i / 9)]
      const rows = { x: (c - 4) * 0.64, y: 0.26, z: (r - 1.5) * 0.68 }
      const [pc, pr, pl] = [i % 4, Math.floor(i / 4) % 3, Math.floor(i / 12)]
      const pack = { x: (pc - 1.5) * 0.66, y: 0.38 + pl * 0.52, z: (pr - 1) * 0.6 }
      const read = reading || scan >= 1 ? Math.max(0, 1 - Math.abs(beamAt - rows.x) * 2.4) * (reading ? 1 : 0) : 0
      const jump = Math.sin(stack * Math.PI) * (0.5 + pl * 0.45)
      const bx = mix(rows.x, pack.x, stack)
      const by = mix(rows.y, pack.y, stack) + read * 0.22 + jump
      const bz = mix(rows.z, pack.z, stack)
      // The chart.
      const past = i < PAST
      const grow = past ? ease(three, 0.08 + i * 0.008, 0.42 + i * 0.008) : ease(three, 0.5 + (i - PAST) * 0.024, 0.68 + (i - PAST) * 0.024)
      const ch = past ? mix(0.5, sales(i), grow) : mix(0.5, 0.03, ease(three, 0.2, 0.42)) + sales(i) * grow
      const cx = (i - (COUNT - 1) / 2) * 0.205

      const x = mix(mix(bar.x, bx, crate), cx, chart)
      const y = mix(mix(h / 2, by, crate), ch / 2, chart)
      const z = mix(mix(0, bz, crate), 0, chart) + Math.sin(crate * Math.PI) * (chance(i) - 0.5) * 1.6
      const turn = Math.sin(crate * Math.PI) * (chance(i + 3) - 0.5) * 2 + Math.sin(chart * Math.PI) * (chance(i + 5) - 0.5) * 2
      pieces.place(i, x, y, z).turn(i, 0, turn, 0)
      pieces.size(i, mix(mix(bar.w, 0.56, crate), 0.15, chart), mix(mix(h, 0.5, crate), ch, chart), mix(mix(0.4, 0.52, crate), 0.42, chart))
      const warn = low ? ease(one, 0.46, 0.54) * (1 - crate) : 0
      const base = tint.copy(DARK).lerp(i % 7 === 3 ? BROWN : DARK, 1 - crate).lerp(CARD, crate).lerp(past ? DARK : AHEAD, chart)
      base.lerp(CORAL, warn)
      if (read > 0.05) base.lerp(PALE, read * 0.6)
      pieces.tint(i, base, warn > 0.5 ? 1 : chance(i) * 0.8)
    }
    pieces.flush()

    this.digits.visible = crate < 0.4
    this.digits.scale.setScalar(Math.max(0.001, 1 - crate * 2.4))
    const line = ease(one, 0.1, 0.26) * (1 - ease(two, 0, 0.12))
    this.level.visible = line > 0
    this.level.position.set(0, LINE, 0.26)
    this.level.scale.x = Math.max(0.001, line * 8)

    // The letter leaves the bar that is running out, and comes to whoever is reading.
    const post = ease(one, 0.58, 0.94)
    this.letter.visible = one > 0.58 && two < 0.16
    const from = BARS[LOW]
    this.letter.position.set(mix(from.x, 0.5, post), mix(0.5, 1.95, post) + Math.sin(post * Math.PI) * 0.7 + Math.sin(time * 1.1) * 0.03, mix(0.1, 2.5, post))
    this.letter.rotation.set(-0.1 + (1 - post) * 2.4, this.set.yaw + (1 - post) * 3.2, Math.sin(time * 0.8) * 0.03 + (1 - post) * 0.6)
    this.letter.scale.setScalar(Math.max(0.001, Math.min(1, post * 1.5) * (1 - ease(two, 0, 0.15))))
    this.flap.rotation.x = -ease(one, 0.86, 1) * 2.7
    this.low.show(pop(one, 0.48, 0.56) * (1 - ease(two, 0, 0.1)), from.x, TALLEST * (1 - SOLD[LOW]) + 0.42, 0.5)

    // What the order stands on.
    const pallet = ease(two, 0.1, 0.3) * (1 - ease(three, 0, 0.2))
    this.floor.visible = pallet > 0
    this.floor.position.y = 0.0
    this.floor.scale.set(Math.max(0.001, pallet * mix(1.18, 0.62, stack)), 1, Math.max(0.001, pallet * mix(1, 0.72, stack)))

    // The line through the sales runs on past today.
    const run = ease(three, 0.4, 0.96) * (COUNT - 1)
    for (let i = 0; i < 35; i++) {
      const [p, n] = [i, i + 1].map((k): Spot => [(k - (COUNT - 1) / 2) * 0.205, sales(k) + 0.26, 0.05])
      const future = i >= PAST - 1
      strand(this.trend, i * 2, 2, p, n, 0, future && i % 2 ? 0 : span(run, i, i + 1), 0.045, future ? CORAL : BROWN, future ? 0.7 : 0)
    }
    this.trend.mesh.visible = three > 0.38
    this.trend.flush()
    this.today.show(pop(three, 0.52, 0.62), (PAST - 0.5 - (COUNT - 1) / 2) * 0.205, 0.26, 0.7)
  }
}
const tint = new THREE.Color()
