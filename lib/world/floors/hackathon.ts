import * as THREE from "three"
import { chance, mix } from "../math"
import { block, ease, Many, pop, rgb, span } from "../tales/set"
import { boxes, Folk, hop, ROOM, WEAR, type Floor, type House } from "./house"

/*
 * DJSCE ACM. A hackathon from one noon to the next. The 24-hour clock goes all the way round while the
 * window turns from day to night to morning, under the posters that called everyone there.
 */

const TABLES = 3
const SEATS = 4
const PEOPLE = TABLES * SEATS
const PAPER = 70
/** Seconds the 24 hours take, and how long the prize is held up after that. */
const DAY = 11
const CHEER = 5
const BRIGHT = ["#d9536a", "#e6b94a", "#4bab84", "#5b8fd1", "#f1ebdf"].map(rgb)
const table = (i: number) => [-0.62 + i * 1.28, 0.34 + (i % 2) * 0.32] as const

export default class Hackathon implements Floor {
  private u = { uHour: { value: 0 } }
  private folk: Folk
  private screens: Many
  private paper: Many
  private cup: Many
  private bowl: THREE.Mesh

  constructor(set: House, tint: THREE.Color) {
    const { u } = this
    const still = boxes(set, 20, 0.012)
    for (let i = 0; i < TABLES; i++) {
      const [x, z] = table(i)
      still.put(x, 0.46, z, 1.06, 0.03, 0.56, "#e9e4da")
      for (const s of [-1, 1]) for (const r of [-1, 1]) still.put(x + s * 0.48, 0.22, z + r * 0.22, 0.026, 0.45, 0.026, "#24272d")
    }
    still.put(2.28, 0.2, 0.92, 0.36, 0.4, 0.36, "#e9e4da")
    still.done()

    // The window.
    const window_ = set.mesh(new THREE.PlaneGeometry(2.5, 1.12), {
      airy: true,
      uniforms: u,
      tools: "uniform float uHour;",
      paint: /* glsl */ `
  vec2 q = vUv;
  // Noon at both ends, midnight in the middle.
  float night = smoothstep(.2, .36, uHour) * (1. - smoothstep(.68, .84, uHour));
  float low = smoothstep(.12, .27, uHour) * (1. - smoothstep(.3, .42, uHour)) + smoothstep(.62, .74, uHour) * (1. - smoothstep(.8, .92, uHour));
  vec3 day_ = mix(vec3(.62, .85, 1.), vec3(.16, .48, .95), q.y);
  vec3 dark_ = mix(vec3(.07, .06, .22), vec3(.012, .014, .06), q.y);
  vec3 sky = mix(day_, dark_, night);
  sky = mix(sky, mix(vec3(1., .42, .16), vec3(.55, .2, .5), q.y), low * .85);
  vec2 cell = floor(q * vec2(36., 16.));
  vec2 f = fract(q * vec2(36., 16.)) - .5;
  sky += night * step(.86, hash(cell)) * smoothstep(.2, 0., length(f)) * (.6 + .4 * sin(uTime * 2. + hash(cell + 4.) * 40.));
  // The sun and then the moon cross it.
  vec2 at_ = vec2(q.x * 2.23, q.y);
  float along = fract(uHour * 2. + .5);
  vec2 orb = vec2(along * 2.6 - .2, .28 + .55 * sin(along * 3.14159));
  float d = length(at_ - orb);
  float moon = step(.25, uHour) * step(uHour, .75);
  sky = mix(sky, mix(vec3(1., .93, .6), vec3(.93, .95, 1.), moon), smoothstep(.1, .088, d));
  // The town, with its lights.
  float col = floor(q.x * 17.);
  float roof = .1 + .24 * hash(vec2(col, 2.));
  vec2 w = fract(vec2(q.x * 51., q.y * 26.));
  float lamps = step(.3, w.x) * step(.35, w.y) * step(.55, hash(floor(vec2(q.x * 51., q.y * 26.)))) * night;
  sky = mix(sky, mix(vec3(.3, .32, .5) * mix(1., .1, night), vec3(1., .72, .3), lamps), step(q.y, roof));
  vec2 bar = abs(fract(q * vec2(3., 1.) + vec2(0., .5)) - .5);
  float frame = max(step(.488, bar.x), step(.47, abs(q.y - .5)));
  colour = mix(vec3(0.), vec3(.93, .9, .93), frame);
  glow = sky * (1. - frame) * mix(.95, 1.1, night);
  shine = .4 * (1. - frame);`,
    })
    window_.position.set(0.2, 2.28, -ROOM.d / 2 + 0.015)

    // Four posters, each its own kind of loud.
    const posters = new Many(set, block(), 4, {
      round: 0.01,
      paint: /* glsl */ `
  shine = .5;
  if (vFace.z > .5) {
    vec2 q = vLocal.xy / vSize.xy + .5;
    vec2 p = (q - .5) * vec2(vSize.x / vSize.y, 1.);
    float k = floor(vTint.a * 4.);
    vec3 a = vTint.rgb, b = vec3(.98, .95, .9), c = vec3(.05, .04, .1);
    if (k < 1.) {
      float r = length(p - vec2(0., .12));
      colour = mix(a, b, step(.5, fract(r * 9.)));
      colour = mix(colour, c, step(q.y, .2) * step(.1, q.x) * step(q.x, .9) * step(.35, fract(q.y * 14.)));
    } else if (k < 2.) {
      colour = mix(a, c, step(.5, fract((p.x + p.y) * 5.)));
      colour = mix(colour, b, step(length(p), .2));
      colour = mix(colour, c, step(abs(p.x) + abs(p.y), .1));
    } else if (k < 3.) {
      vec2 g = floor(q * vec2(6., 9.));
      colour = mix(c, mix(a, b, step(.7, hash(g + 1.))), step(.42, hash(g)));
    } else {
      float s = atan(p.x, p.y + .05);
      colour = mix(b, a, step(.5, fract(s * 2.55)));
      colour = mix(colour, c, step(length(p + vec2(0., .05)), .15));
    }
  }
  glow = colour * .25;`,
    })
    ;[
      [-2.3, 2.42],
      [-1.62, 2.3],
      [-2.24, 1.5],
      [-1.58, 1.4],
    ].forEach(([x, y], i) => posters.place(i, x, y, -ROOM.d / 2 + 0.03).size(i, 0.56, 0.78, 0.03).turn(i, 0, 0, (chance(i + 3) - 0.5) * 0.12).tint(i, BRIGHT[i], (i + 0.5) / 4))
    posters.flush()

    const clock = set.mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.08, 48).rotateX(Math.PI / 2), {
      uniforms: u,
      tools: "uniform float uHour;",
      paint: /* glsl */ `
  colour = vec3(.06, .05, .09);
  if (vFace.z > .5) {
    vec2 p = vLocal.xy;
    float r = length(p);
    float a = fract(atan(p.x, p.y) / 6.28318 + 1.);
    // All 24 hours on one face, and as many of them filled as have passed.
    float tick = smoothstep(.12, .07, abs(fract(a * 24. + .5) - .5)) * step(.355, r) * step(r, .41);
    float past = step(a, uHour) * step(.21, r) * step(r, .335);
    float turn = uHour * 6.28318;
    vec2 d = vec2(sin(turn), cos(turn));
    float hand = smoothstep(.022, .014, length(p - d * clamp(dot(p, d), 0., .36)));
    vec3 c = mix(vec3(.96, .94, .97), vec3(.06, .05, .09), tick);
    c = mix(c, vec3(1., .36, .3), past * .9);
    c = mix(c, vec3(.06, .05, .09), max(hand, smoothstep(.05, .044, r)));
    colour = c;
    glow = c * .4;
  }`,
    })
    clock.position.set(2.12, 2.3, -ROOM.d / 2 + 0.05)

    this.folk = new Folk(set, PEOPLE, tint, PEOPLE)
    this.screens = new Many(set, new THREE.BoxGeometry(1, 1, 1), PEOPLE, { paint: "shine = .5;" })
    this.paper = new Many(set, new THREE.BoxGeometry(1, 1, 1), PAPER, { airy: true, paint: "shine = .2;" })
    this.cup = new Many(set, block(), 3, { round: 0.02, paint: "shine = 1.4; rough = .1;" })
    this.bowl = set.mesh(new THREE.SphereGeometry(0.17, 24, 12, 0, Math.PI * 2, Math.PI * 0.46, Math.PI * 0.54), {
      paint: "colour = vec3(1., .62, .1); shine = 1.6; rough = .1; glow = colour * .12;",
      options: { side: THREE.DoubleSide },
    })
  }

  update(t: number, time: number) {
    const { u } = this
    const round = Math.max(0, t - 0.4) % (DAY + CHEER)
    const hour = span(round, 0, DAY)
    u.uHour.value = hour
    const cheer = round > DAY ? round - DAY : 0
    // It gets late: some put their heads down for a while.
    const late = ease(hour, 0.46, 0.56) * (1 - ease(hour, 0.68, 0.78))

    for (let i = 0; i < PEOPLE; i++) {
      const [tx, tz] = table(Math.floor(i / SEATS))
      const [c, r] = [i % 2, Math.floor((i % SEATS) / 2)]
      const x = tx + (c - 0.5) * 0.5
      const z = tz + (r ? 0.5 : -0.5)
      const come = pop(t, 0.35 + i * 0.05, 0.75 + i * 0.05)
      const tired = chance(i + 5) > 0.55 ? late : 0
      const jump = cheer > 0 && cheer < 3.6 ? Math.abs(Math.sin(cheer * 5 + i)) * 0.09 : 0
      const busy = Math.sin(time * (1.6 + chance(i)) + i) * 0.02
      this.folk.stand(i, x, jump, z, 1.16 * come, WEAR[(i * 5 + 2) % WEAR.length], Math.sin(time + i) * 0.012, r ? Math.PI : 0, 0.05 + busy + tired * 0.34)
      // The screens at the back of a table face the other way, so only their lids show.
      this.screens.place(i, x, 0.565, tz + (r ? 0.07 : -0.07)).size(i, 0.27 * Math.min(1, come), 0.18 * Math.min(1, come), 0.012).turn(i, r ? -0.28 : 0.28, 0, 0).tint(i, r ? GLOW : LID, r ? 0.9 : 0)
    }
    this.screens.flush()

    // The prize, held back until the time is up.
    const won = cheer > 0 ? pop(cheer, 0, 0.5) * (1 - ease(cheer, 4.5, 5)) : 0
    const y = 0.4 + won * 0.02
    this.cup.place(0, 2.28, y + 0.04, 0.92).size(0, 0.26, 0.08, 0.26).tint(0, DARK)
    this.cup.place(1, 2.28, y + 0.14, 0.92).size(1, 0.05, 0.16, 0.05).tint(1, PRIZE, 0.15)
    this.cup.place(2, 2.28, y + 0.36, 0.92).size(2, 0.46, 0.05, 0.04).tint(2, PRIZE, 0.15)
    this.cup.flush()
    this.bowl.position.set(2.28, y + 0.4, 0.92)
    this.bowl.scale.setScalar(1 + won * 0.18)

    for (let i = 0; i < PAPER; i++) {
      const s = cheer - chance(i) * 0.5
      if (s <= 0 || s > 4) {
        this.paper.hide(i)
        continue
      }
      // Up out of the middle of the room, and then down slowly.
      const [vx, vz] = [(chance(i + 11) - 0.5) * 3.4, (chance(i + 23) - 0.5) * 1.6]
      const out = 1 - Math.exp(-s * 2.2)
      const high = mix(0.6, 2.6 + chance(i + 31) * 0.4, out) - Math.max(0, s - 0.7) * 0.75
      const small = high < 0.05 ? 0 : 1 - ease(s, 3.4, 4)
      this.paper.place(i, 0.75 + vx * out + Math.sin(s * 3 + i) * 0.06, Math.max(0.03, high), 0.3 + vz * out).size(i, 0.075 * small, 0.045 * small, 0.01).turn(i, s * 4 + i, s * 3, i).tint(i, BRIGHT[i % BRIGHT.length], 0.5)
    }
    this.paper.flush()

    const glad = cheer > 0 && cheer < 3.6 ? hop((cheer * 1.6) % 1, 0.18) : 0
    this.folk.veerAt(-1.98, glad * 0.5, -0.25, 1.34, Math.sin(time * 0.9) * 0.012, 0.45)
    this.folk.flush()
  }
}
const LID = rgb("#8d8a99")
const GLOW = rgb("#cfe0ff")
const DARK = rgb("#2a2230")
const PRIZE = rgb("#ffc23a")
