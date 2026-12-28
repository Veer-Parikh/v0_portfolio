import * as THREE from "three"
import { mix } from "../math"
import { block, ease, Many, rgb, span } from "../tales/set"
import { boxes, Folk, WEAR, type Floor, type House } from "./house"

/*
 * Express Rupya. Web pages come past on a belt. An arm lifts a row of data off each and hangs it in a
 * table, and on the side wall the day's attendance fills in by itself.
 */

const CELLS = 7
const ROWS = 6
const TABLE = { x: 0.1, y: 1.98, z: -1.22, w: 3.5, h: 1.5 }
/** Seconds for one page, and how far apart they are on the belt. */
const TURN = 1.35
const APART = 0.98
const PAGES = 6
const PICK = [0.35, 0.92, 0.72] as const
const BASE = new THREE.Vector3(1.75, 0.5, -0.45)
const [LOWER, UPPER] = [1.25, 1.35]
const HUES = ["#d98a62", "#e0bb6a", "#f1ebdf", "#86b8a2", "#86a3cf"].map(rgb)
const hue = (row: number, c: number) => HUES[(row * 3 + c * 2 + (c === 0 ? row : 0)) % HUES.length]

const [tip, knee, along, bend] = [0, 0, 0, 0].map(() => new THREE.Vector3())
const X = new THREE.Vector3(1, 0, 0)
const q = new THREE.Quaternion()

export default class Scraper implements Floor {
  private pages: Many
  private cells: Many
  private arm: Many
  private folk: Folk
  private u = { uRun: { value: 0 }, uDay: { value: 0 } }

  constructor(set: House, tint: THREE.Color) {
    const still = boxes(set, 9)
    still.put(TABLE.x, TABLE.y, TABLE.z - 0.07, TABLE.w + 0.2, TABLE.h + 0.2, 0.08, "#1d1b19")
    for (const x of [-2.3, -1.1, 0.1, 1.3]) still.put(x, 0.2, 0.72, 0.05, 0.4, 0.5, "#2c3038")
    still.put(BASE.x, 0.22, BASE.z, 0.52, 0.44, 0.5, "#d9d4ca")
    still.done()
    const belt = set.mesh(new THREE.BoxGeometry(4.3, 0.1, 0.62), {
      uniforms: this.u,
      tools: "uniform float uRun;",
      paint: "colour = vec3(.045, .038, .028) * (1. + 1.6 * step(.88, fract((vLocal.x - uRun) * 5.)) * step(.5, vFace.y)); shine = .5;",
    })
    belt.position.set(-0.52, 0.44, 0.72)
    this.pages = new Many(set, block(), PAGES, {
      round: 0.02,
      paint: /* glsl */ `
  shine = .35;
  if (abs(vFace.z) > .5) {
    vec2 q = vLocal.xy / vSize.xy + .5;
    if (vFace.z < 0.) q.x = 1. - q.x;
    float bar = step(.87, q.y);
    float dots = step(length((q - vec2(.09 + .07 * floor(clamp((q.x - .055) / .07, 0., 2.)), .935)) * vSize.xy), .014);
    colour = mix(vec3(.96, .95, .92), vTint.rgb, bar);
    colour = mix(colour, vec3(1.), dots);
    float image = step(.1, q.x) * step(q.x, .9) * step(.56, q.y) * step(q.y, .8);
    colour = mix(colour, vTint.rgb * .55 + .4, image);
    float line = step(.32, fract(q.y * 11.)) * step(.1, q.x) * step(q.x, .55 + .35 * hash(vec2(floor(q.y * 11.), 3.))) * step(q.y, .5) * step(.08, q.y);
    // The row that gets lifted off leaves a gap.
    float row = step(.24, q.y) * step(q.y, .34);
    colour = mix(colour, vec3(.62, .6, .56), line * (1. - row));
    colour = mix(colour, vec3(1., .5, .2), row * step(.1, q.x) * step(q.x, .9) * step(vTint.a, .5) * .9);
  }
  glow = colour * .16;`,
    })
    this.cells = new Many(set, block(), CELLS * (ROWS + 1), { round: 0.02, paint: "shine = .3;" })
    this.arm = new Many(set, block(), 5, { round: 0.05, paint: "shine = .9;" })
    const wall = set.mesh(new THREE.PlaneGeometry(1.7, 1.25).rotateY(-Math.PI / 2), {
      airy: true,
      uniforms: this.u,
      tools: "uniform float uDay;",
      paint: /* glsl */ `
  vec2 q = vUv * vec2(9., 6.);
  vec2 c = floor(q);
  float day_ = c.x + (5. - c.y) * 9.;
  float r = length(fract(q) - .5);
  float dot_ = smoothstep(.36, .3, r);
  float in_ = smoothstep(day_ / 54., day_ / 54. + .02, uDay);
  float missing = step(.9, hash(c + 3.));
  colour = mix(vec3(.05, .042, .03), mix(vec3(.13, .11, .08), mix(vec3(.1, .72, .4), vec3(1., .36, .16), missing), in_), dot_);
  glow = colour * dot_ * in_ * .9;
  shine = .3;`,
    })
    wall.position.set(2.66, 1.95, -0.15)
    this.folk = new Folk(set, 1, tint)
  }

  update(t: number, time: number) {
    const run = Math.max(0, t - 0.2) / TURN
    const n = Math.floor(run)
    const f = run - n
    // The belt moves a page on, then waits while its row is taken.
    const moved = n + ease(f, 0.55, 1)
    this.u.uRun.value = moved * APART
    this.u.uDay.value = (t * 0.11) % 1.15
    for (let i = 0; i < PAGES; i++) {
      // Page n is under the arm during turn n.
      const k = n - 1 + i
      const x = PICK[0] + (moved - k) * APART
      const taken = k < n || (k === n && f > 0.16)
      const in_ = Math.min(1, Math.max(0, Math.min(x + 2.62, 1.52 - x) * 6))
      this.pages.place(i, x, 0.5 + 0.41, PICK[2] - 0.02).size(i, 0.68 * in_, 0.82 * in_, 0.05).turn(i, -0.12, 0, 0).tint(i, HUES[[0, 3, 4, 1][((k % 4) + 4) % 4]], taken ? 1 : 0)
    }
    this.pages.flush()

    // The table fills from the top, and rows move up to make space.
    const rowY = (r: number) => TABLE.y + TABLE.h / 2 - ((r + 0.5) / ROWS) * TABLE.h
    const full = Math.max(0, n - ROWS + (f > 0.02 ? 1 : 0))
    const slot = Math.min(n, ROWS - 1)
    const up = n >= ROWS ? ease(f, 0.0, 0.3) : 1
    const goal = [TABLE.x, rowY(slot), TABLE.z + 0.03] as const
    const lift = ease(f, 0.14, 0.52)
    for (let r = 0; r <= ROWS; r++) {
      // One spare row, for the one that leaves at the top.
      const k = full - 1 + r
      const held = k === n
      for (let c = 0; c < CELLS; c++) {
        const i = r * CELLS + c
        const across = (c - (CELLS - 1) / 2) / CELLS
        if (k < 0 || k > n || t <= 0.2 || (held && f < 0.14)) {
          this.cells.hide(i)
          continue
        }
        const place = r - 1 + (n >= ROWS ? 1 - up : 0)
        const gone = Math.max(0, -place)
        const wide = mix(0.62, TABLE.w, held ? lift : 1)
        const [x, y, z] = held
          ? [mix(PICK[0], goal[0], lift), mix(PICK[1] - 0.18, goal[1], lift) + Math.sin(lift * Math.PI) * 0.3, mix(PICK[2] + 0.05, goal[2], lift)]
          : [TABLE.x, rowY(place), TABLE.z]
        this.cells.place(i, x + across * wide, y, z).size(i, (wide / CELLS) * 0.86 * (1 - gone), mix(0.09, 0.19, held ? lift : 1) * (1 - gone), 0.05).tint(i, hue(k, c), 0.3 + (held ? 0.5 : 0))
      }
    }
    this.cells.flush()

    // The arm: over the page, up to the table, and back.
    const rest = [PICK[0] + 0.1, PICK[1] + 0.55, PICK[2] - 0.1] as const
    const down = 1 - ease(f, 0, 0.12)
    const back = ease(f, 0.6, 0.98)
    if (lift < 1) tip.set(mix(PICK[0], goal[0], lift), mix(PICK[1] - 0.1 + down * 0.5, goal[1], lift) + Math.sin(lift * Math.PI) * 0.3, mix(PICK[2] + 0.1, goal[2] + 0.12, lift))
    else tip.set(mix(goal[0], PICK[0], back), mix(goal[1], PICK[1] + 0.4, back) + Math.sin(back * Math.PI) * 0.2, mix(goal[2] + 0.12, PICK[2] + 0.1, back))
    if (t <= 0.2) tip.set(rest[0] + Math.sin(time * 0.7) * 0.05, rest[1] + Math.sin(time) * 0.04, rest[2])
    along.subVectors(tip, BASE)
    const far = Math.min(along.length(), LOWER + UPPER - 0.01)
    along.normalize()
    const a = (LOWER * LOWER - UPPER * UPPER + far * far) / (2 * far)
    bend.set(0, 1, 0).addScaledVector(along, -along.y).normalize()
    knee.copy(BASE).addScaledVector(along, a).addScaledVector(bend, Math.sqrt(Math.max(0, LOWER * LOWER - a * a)))
    this.limb(0, BASE, knee, 0.17)
    this.limb(1, knee, tip, 0.13)
    this.arm.place(2, BASE.x, BASE.y, BASE.z).size(2, 0.34).tint(2, STEEL)
    this.arm.place(3, knee.x, knee.y, knee.z).size(3, 0.27).turn(3, 0, 0, time * 0.4).tint(3, STEEL)
    this.arm.place(4, tip.x, tip.y, tip.z).size(4, 0.46, 0.08, 0.1).tint(4, STEEL, 0.1)
    this.arm.flush()

    this.folk.veerAt(2.05, 0, 0.8, 1.34, Math.sin(time * 0.9) * 0.012, -0.5)
    this.folk.stand(0, -2.1, 0, -0.35, 1.3, WEAR[0], Math.sin(time * 0.8 + 2) * 0.012, 0.6)
    this.folk.flush()
  }
  private limb(i: number, a: THREE.Vector3, b: THREE.Vector3, thick: number) {
    along.subVectors(b, a)
    const long = along.length()
    this.arm.place(i, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2).size(i, long + thick * 0.4, thick, thick).face(i, q.setFromUnitVectors(X, along.divideScalar(long || 1))).tint(i, ORANGE, 0.08)
  }
}
const ORANGE = rgb("#e9743c")
const STEEL = rgb("#2c3038")
