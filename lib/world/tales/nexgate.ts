import * as THREE from "three"
import { chance, mix } from "../math"
import { block, ease, Many, part, pop, rgb, Sign, span, Stage, strand, type Beat, type Spot, type Tale } from "./set"

/*
 * NexGate. A gated town in the evening, with one way in. A car waits at the barrier until somebody
 * at home says yes, vans find the homes that booked them, and then all the homes meet in the sky.
 */

const WALL = [rgb("#b49cf0"), rgb("#9a80e2"), rgb("#d9c6ff"), rgb("#f3dcff")]
const ROOF = rgb("#5b3fa8")
const YES = rgb("#4fd39a")
const LAMP = rgb("#ffd27a")
const ROAD = 0.55

type Home = { x: number; z: number; w: number; h: number; d: number }
/** Two rows of homes, with the road between them. */
const HOMES: Home[] = [-3.0, -1.75, -0.5, 0.8, 2.1, 3.4].flatMap((x, i) => [
  { x: x + 0.55, z: -1.45 - chance(i) * 0.2, w: 0.86, h: 1.15 + chance(i + 4) * 1.5, d: 0.86 },
  { x: x + 0.75, z: 2.35, w: 0.8, h: 0.62 + chance(i + 9) * 0.42, d: 0.74 },
])
/** Who the visitor has come to see, and who has booked what. */
const ASKED = 6
const BOOKED = [
  { home: 2, says: "Plumbing", colour: rgb("#4aa3ff"), at: 0.02 },
  { home: 9, says: "Laundry", colour: rgb("#ff8a5c"), at: 0.2 },
]
const GATE = -3.55

/** Along the road, then off it to the front of a home. */
function drive(t: number, home: Home, from: number) {
  const far = home.x - from
  const turn = home.z < ROAD ? -0.72 : 0.72
  const along = far * Math.min(1, t / 0.82)
  const aside = turn * ease(t, 0.72, 1)
  return { x: from + along, z: ROAD + aside, yaw: ease(t, 0.7, 0.82) * (turn < 0 ? 1.2 : -1.2) }
}

export default class NexGate implements Tale {
  readonly set = new Stage(8)
  readonly shots = [
    { look: [0.1, 0.7, 0.4], yaw: -0.5, tip: 0.46, wide: 6.1, high: 3.6 },
    { look: [-0.35, 1, 0.4], yaw: -0.4, tip: 0.5, wide: 5.7, high: 3.7 },
    { look: [0.2, 0.6, 0.4], yaw: 0.36, tip: 0.68, wide: 5.9, high: 3.8 },
    { look: [0, 2.0, 0.2], yaw: 0, tip: 0.24, wide: 5.7, high: 3.9 },
  ] as const
  private cars: Many
  private arm: THREE.Mesh
  private line: Many
  private tiles: Many
  private notes: Many
  private u = { uAsked: { value: 0 }, uAwake: { value: 1 } }
  private ask: Sign
  private vans: Sign[]
  private paid: Sign

  constructor() {
    const { set, u } = this
    set.ground(-0.5)
    const box = block()

    // The plot, the road, the wall round it and the trees.
    const still = new Many(set, box, 32, { round: 0.03, paint: "shine = .35;" })
    let n = 0
    const put = (x: number, y: number, z: number, w: number, h: number, d: number, tint: THREE.Color, glow = 0) => still.place(n, x, y, z).size(n, w, h, d).tint(n++, tint, glow)
    put(0.15, -0.25, 0.4, 9.3, 0.5, 6.2, rgb("#6f55bd"))
    put(-0.5, 0.012, ROAD, 10.6, 0.03, 0.95, rgb("#2c1c55"))
    for (let i = 0; i < 13; i++) put(-4.9 + i * 0.76, 0.03, ROAD, 0.3, 0.012, 0.035, rgb("#ffe6ff"))
    const wall = rgb("#efd9ff")
    put(GATE - 0.3, 0.28, -1.36, 0.14, 0.56, 2.56, wall)
    put(GATE - 0.3, 0.28, 2.33, 0.14, 0.56, 2.3, wall)
    put(0.45, 0.2, -2.6, 8.4, 0.4, 0.12, wall)
    put(4.7, 0.2, 0.4, 0.12, 0.4, 6, wall)
    // The guard's booth, and the post that holds the barrier.
    put(GATE - 0.25, 0.42, -0.42, 0.6, 0.84, 0.6, rgb("#ffe6ff"))
    put(GATE - 0.25, 0.9, -0.42, 0.78, 0.1, 0.78, ROOF)
    put(GATE - 0.25, 0.5, -0.11, 0.38, 0.34, 0.03, LAMP, 1.1)
    put(GATE - 0.56, 0.5, -0.42, 0.03, 0.34, 0.38, LAMP, 1.1)
    put(GATE - 0.3, 0.3, 0.0, 0.16, 0.6, 0.16, rgb("#ff5d6c"))
    const trees = new Many(set, new THREE.IcosahedronGeometry(0.5, 2), 24, { paint: "shine = .15;" })
    for (let i = 0; i < 24; i++) {
      const [x, z] = i < 13 ? [-3 + i * 0.62, i % 2 ? -0.42 : -2.38] : [-2.9 + (i - 13) * 0.72, 3.15]
      const r = 0.2 + chance(i) * 0.12
      trees.place(i, x + chance(i + 30) * 0.2, r * 1.15, z).size(i, r * 2, r * 2.5, r * 2).tint(i, i % 3 ? rgb("#3f9c8b") : rgb("#58b99a"))
    }
    trees.flush()
    while (n < 32) still.hide(n++)
    still.flush()

    const homes = new Many(set, box, HOMES.length * 2, {
      round: 0.04,
      uniforms: u,
      tools: `uniform float uAsked, uAwake;`,
      paint: /* glsl */ `
  shine = .3;
  // Windows on every side: some are lit, and now and then one changes.
  if (vTint.a < .5 && abs(vFace.y) < .5) {
    vec2 across = abs(vFace.x) > .5 ? vec2(vLocal.z, vSize.z) : vec2(vLocal.x, vSize.x);
    vec2 cell = vec2((across.x / across.y + .5) * 3., (vLocal.y + vSize.y * .5) / .3);
    vec2 f = abs(fract(cell) - .5);
    vec2 id = floor(cell) + floor(vPos.xz * 1.3) * 7. + vFace.xz * 3.;
    float pane = step(f.x, .27) * step(f.y, .3) * step(.5, cell.y) * step(cell.y, vSize.y / .3 - .35);
    float lit = step(.42, hash(id + floor(uTime * .08 + hash(id) * 9.)));
    float me = step(abs(vTint.a - .25), .01) * uAsked;
    vec3 glass = mix(vec3(.09, .05, .22), vec3(1., .66, .24), max(lit * .9 * uAwake, me));
    colour = mix(vTint.rgb, glass, pane);
    glow = glass * pane * max(lit * .75 * uAwake, me * 1.2);
  } else glow = vec3(0.);`,
    })
    HOMES.forEach(({ x, z, w, h, d }, i) => {
      homes.place(i * 2, x, h / 2, z).size(i * 2, w, h, d).tint(i * 2, WALL[i % 4], i === ASKED ? 0.25 : 0)
      homes.place(i * 2 + 1, x, h + 0.05, z).size(i * 2 + 1, w + 0.12, 0.1, d + 0.12).tint(i * 2 + 1, ROOF, 1)
    })
    homes.flush()

    // A visitor's car and two vans, each a body, a cabin and four wheels.
    this.cars = new Many(set, box, 21, { round: 0.05, paint: "shine = 1.4;" })
    this.arm = set.mesh(new THREE.BoxGeometry(0.07, 0.07, 1.2).translate(0, 0, 0.6), {
      paint: "colour = mix(vec3(.95, .9, 1.), vec3(.95, .12, .16), step(.5, fract(vLocal.z * 2.6)));",
    })
    this.arm.position.set(GATE - 0.3, 0.56, 0)
    this.line = new Many(set, box, 72, { round: 0.02, airy: true, paint: "shine = 0.;" })
    this.ask = new Sign(set, ["Let them in?", "Yes"], { w: 2.1, h: 0.62, size: 90 })
    this.vans = BOOKED.map(({ says }) => new Sign(set, [says], { w: 1.5, h: 0.48, size: 104 }))
    this.paid = new Sign(set, ["Paid"], { w: 1.1, h: 0.46, size: 150, paper: "#4fd39a", ink: "#0c2a1d" })

    this.tiles = new Many(set, box, 12, {
      round: 0.05,
      paint: /* glsl */ `
  shine = .4;
  // Somebody on a call: a head and shoulders in front of their own wall.
  if (vFace.z > .5) {
    vec2 p = vLocal.xy / vSize.y;
    float who = floor(vTint.a * 32. + .5);
    p.y += .015 * sin(uTime * (1.2 + hash(vec2(who)) ) + who);
    vec3 skin = mix(vec3(.38, .19, .11), vec3(.86, .56, .4), hash(vec2(who, 2.)));
    vec3 hair = mix(vec3(.03, .02, .03), vec3(.2, .09, .05), hash(vec2(who, 5.)));
    vec3 top = .5 + .42 * cos(vec3(0., 2.1, 4.2) + who * 1.7);
    vec3 c = mix(vTint.rgb, vTint.rgb * .62, smoothstep(.1, -.5, p.y));
    c = mix(c, top, smoothstep(.012, -.012, length((p - vec2(0., -.52)) * vec2(1., 1.25)) - .34));
    c = mix(c, hair, smoothstep(.012, -.012, length((p - vec2(0., .1)) * vec2(1.02, .92)) - .2));
    c = mix(c, skin, smoothstep(.012, -.012, length((p - vec2(0., .04)) * vec2(1.12, .95)) - .165));
    colour = c;
    glow = c * .3;
  } else glow = vec3(0.);`,
    })
    this.notes = new Many(set, box, 12, { round: 0.01, paint: "shine = .3; if (abs(vFace.y) > .5) colour = mix(vTint.rgb, vec3(1.), smoothstep(.02, .0, abs(length(vLocal.xz) - .07))); glow = colour * .35;" })
  }

  /** Put one of the cars on the road. */
  private car(i: number, x: number, z: number, yaw: number, tint: THREE.Color, van: boolean, size: number) {
    const { cars } = this
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)]
    const at = (k: number, dx: number, y: number, dz: number, w: number, h: number, d: number, colour: THREE.Color, glow = 0) =>
      cars.place(i * 7 + k, x + (dx * c + dz * s) * size, y * size, z + (-dx * s + dz * c) * size).size(i * 7 + k, w * size, h * size, d * size).turn(i * 7 + k, 0, yaw, 0).tint(i * 7 + k, colour, glow)
    at(0, 0, van ? 0.27 : 0.2, 0, 0.82, van ? 0.36 : 0.2, 0.42, tint)
    if (van) at(1, 0.24, 0.42, 0, 0.3, 0.16, 0.37, rgb("#cfe4ff"), 0.15)
    else at(1, -0.04, 0.36, 0, 0.44, 0.18, 0.36, rgb("#cfe4ff"), 0.15)
    for (let k = 0; k < 4; k++) at(2 + k, k < 2 ? 0.25 : -0.25, 0.09, k % 2 ? 0.2 : -0.2, 0.17, 0.17, 0.07, rgb("#160c2c"))
    at(6, 0.41, 0.2, 0, 0.03, 0.06, 0.34, LAMP, 1.4)
  }

  update({ b, time }: Beat) {
    const { u, line, tiles, notes } = this
    const [one, two, three] = [part(0, b), part(1, b), part(2, b)]

    // Someone is at the gate. The house is asked, says yes, and the barrier lifts.
    const home = HOMES[ASKED]
    const wait = GATE - 0.95
    const come = ease(one, 0, 0.26)
    const go = span(one, 0.72, 1)
    const at = go > 0 ? drive(ease(go, 0, 1), home, wait) : { x: mix(-7.4, wait, come), z: ROAD, yaw: 0 }
    this.car(0, at.x, at.z, at.yaw, rgb("#ff7d8e"), false, one > 0 ? 1.15 : 0.0001)
    const lift = Math.max(ease(one, 0.62, 0.74) * (1 - ease(one, 0.92, 1)), ease(two, 0, 0.06) * (1 - ease(two, 0.5, 0.6)))
    this.arm.rotation.x = -lift * 1.35
    const yes = one > 0.54
    u.uAsked.value = ease(one, 0.36, 0.42) * (1 - ease(two, 0, 0.1))
    this.ask.say(yes ? 1 : 0, yes ? YES : rgb("#ffffff"))
    this.ask.show(pop(one, 0.36, 0.44) * (1 - ease(one, 0.9, 1)), home.x, home.h + 0.7, home.z)

    let k = 0
    const booth: Spot = [GATE - 0.25, 1, -0.42]
    const top: Spot = [home.x, home.h + 0.12, home.z]
    strand(line, k, 24, booth, top, 0.9, ease(one, 0.24, 0.38) * (1 - ease(one, 0.92, 1)), 0.035, yes ? YES : LAMP, 1)
    k += 24

    // The vans that were booked. Where each one is can be followed from home.
    BOOKED.forEach(({ home: h, colour, at: start }, i) => {
      const to = HOMES[h]
      const t = ease(two, start, start + 0.6)
      const p = drive(t, to, -7.2)
      this.car(i + 1, p.x, p.z, p.yaw, colour, true, two > start ? 1.2 : 0.0001)
      const there = t >= 1
      this.vans[i].say(0, there ? YES : rgb("#ffffff"))
      this.vans[i].show(pop(two, start + 0.06, start + 0.16) * (1 - ease(three, 0, 0.12)), p.x, 1.1 + (there ? 0.06 * Math.sin(time * 2 + i) : 0), p.z)
      const roof: Spot = [to.x, to.h + 0.1, to.z]
      strand(line, k, 24, roof, [p.x, 0.62, p.z], 0.5, ease(two, start + 0.04, start + 0.16) * (1 - ease(three, 0, 0.1)), 0.03, colour, 0.9)
      k += 24
    })
    line.flush()
    this.cars.flush()

    // Everybody's window comes up out of their own roof and takes its place in the meeting.
    HOMES.forEach((h, i) => {
      const t = ease(three, 0.02 + i * 0.022, 0.42 + i * 0.022)
      const [c, r] = [i % 4, Math.floor(i / 4)]
      const x = mix(h.x, (c - 1.5) * 1.5, t)
      const y = mix(h.h, 4.75 - r * 1.06, t) + Math.sin(time * 0.9 + i) * 0.02 * t
      const z = mix(h.z, -0.4, t)
      tiles.place(i, x, y, z).turn(i, mix(-1.2, -0.06, t), 0, 0).tint(i, WALL[(i + 1) % 4], i / 32)
      tiles.size(i, 1.4 * Math.min(1, t * 1.6), 0.96 * Math.min(1, t * 1.6), 0.07)
      // Then each home pays, and it goes to the office at the gate.
      const pay = span(three, 0.55 + i * 0.016, 0.76 + i * 0.016)
      const e = ease(pay, 0, 1)
      notes.place(i, mix(h.x, GATE - 0.25, e), mix(h.h, 1, e) + Math.sin(e * Math.PI) * 1.1, mix(h.z, -0.42, e)).turn(i, pay * 5, pay * 7, 0).tint(i, YES)
      if (pay > 0 && pay < 1) notes.size(i, 0.34, 0.03, 0.2)
      else notes.hide(i)
    })
    tiles.mesh.visible = three > 0
    notes.mesh.visible = three > 0.5
    this.paid.show(pop(three, 0.84, 0.94), GATE - 0.25, 1.32, -0.3)
    tiles.flush()
    notes.flush()
  }
}
