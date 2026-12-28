import * as THREE from "three"
import { roles } from "../../content"
import { DISTANCE, type View } from "../kit"
import { light } from "../light"
import { chance, clamp, damp, mix, smooth } from "../math"
import { block, Many, rest, rgb, words } from "../tales/set"
import { boxes, House, PITCH, ROOM, SPOTS, STORIES, type Floor, type Making } from "./house"
import Hackathon from "./hackathon"
import Lesson from "./lesson"
import Pipes from "./pipes"
import School from "./school"
import Scraper from "./scraper"
import Trading from "./trading"

/*
 * The building beside the ID passes, cut open like a doll's house. Every pass opens one of its floors:
 * the reader by the door turns green, the lights come on, and something starts to happen.
 */

/** One for each role, in the same order. */
const PLAN: Making[] = [Trading, Lesson, School, Scraper, Pipes, Hackathon]

const STONE = rgb("#eceae6")
const PLASTER = rgb("#efeae2")
const IRON = rgb("#24272d")
const LEAVES = 70
const SLAB = PITCH - ROOM.h
const PILLAR = 0.86
const EDGE = 0.2
const AMBER = rgb("#ffb45c")
const GREEN = rgb("#35e69a")
const numbers = (c: THREE.Color) => c.toArray().map((v) => v.toFixed(4))
/** What each floor is laid with: 0 dark boards, 1 light boards, 2 raised tiles, 3 poured concrete, 4 terrazzo. */
const FINISH = [0, 1, 2, 3, 4, 1]
const BOARDS = /* glsl */ `
uniform float uFinish;
vec3 finish(vec2 q) {
  vec3 c;
  if (uFinish < 1.5) {
    float row = floor(q.y / .2);
    float along = q.x + hash(vec2(row, 1.)) * 2.;
    float id = hash(vec2(row, floor(along / 1.3)));
    float grain = sin(q.y * 95. + sin(along * 5. + id * 20.) * 1.5 + id * 40.) * .5 + .5;
    c = uFinish < .5 ? mix(vec3(.15, .078, .043), vec3(.25, .14, .078), id * .75 + grain * .25) : mix(vec3(.5, .35, .215), vec3(.66, .5, .335), id * .75 + grain * .25);
    vec2 f = vec2(fract(along / 1.3) * 1.3, fract(q.y / .2) * .2);
    c *= 1. - .5 * max(1. - smoothstep(0., .014, f.x), 1. - smoothstep(0., .012, f.y));
  } else if (uFinish < 2.5) {
    vec2 f = abs(fract(q / .56) - .5) * .56;
    c = mix(vec3(.4, .43, .43), vec3(.46, .49, .485), hash(floor(q / .56))) * (1. - .45 * smoothstep(.268, .278, max(f.x, f.y)));
  } else if (uFinish < 3.5) {
    float cloud = sin(q.x * 2.1 + sin(q.y * 2.7) * 1.3) * sin(q.y * 1.9 + sin(q.x * 1.6)) * .5 + .5;
    c = mix(vec3(.38, .355, .32), vec3(.46, .435, .4), cloud);
  } else {
    vec2 cell = floor(q * 17.);
    vec2 at = fract(q * 17.) - .5 - (vec2(hash(cell), hash(cell + 7.)) - .5) * .5;
    float chip = step(length(at * vec2(1., .7 + hash(cell + 3.))), .1 + .22 * hash(cell + 11.));
    vec3 stone = mix(vec3(.62, .3, .2), vec3(.17, .24, .27), step(.4, hash(cell + 5.)));
    c = mix(vec3(.66, .65, .62), mix(stone, vec3(.42), step(.72, hash(cell + 9.))), chip * .75);
  }
  return c;
}`
/** The way the whole building is turned towards the reader. */
const TIP = 0.2
const YAW = -0.13

type Story = { group: THREE.Group; floor: Floor; t: number; on: boolean }
/** What the passes share the screen with, in CSS pixels. */
export type Hall = { left: number; top: number; right: number; bottom: number }

export class Tower {
  readonly set = new House(6)
  private stories: Story[] = []
  private readers: Many
  private names: THREE.Mesh[] = []
  private wave: THREE.Mesh
  private waving = { value: 0 }
  private tapped = 9
  /** Where the building is held: the middle of the room that is level with the reader's eyes. */
  private pivot = new THREE.Vector3()
  private size = 1
  /** Where a floor's reader hangs on the wall. */
  private hook = [0, 0] as readonly [number, number]
  private turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(TIP, YAW, 0))
  /** Comes up from below the first time it is ready, wherever the page is by then. */
  private risen = 0
  private ride = -9
  /** The reader on the floor that is level with the reader's eyes, in the room's own space. */
  readonly door = new THREE.Vector3()

  constructor() {
    const { set } = this
    set.yaw = -YAW
    set.tip = TIP
    this.outside()

    this.readers = new Many(set, block(), STORIES * 2, {
      round: 0.035,
      paint: /* glsl */ `
  shine = 1.1; rough = .06;
  if (vTint.a > .01) {
    // Black glass with one thin ring of light in it, and three arcs that mean "hold it here".
    colour = vec3(.008, .009, .011);
    glow = vec3(0.);
    if (vFace.z > .5) {
      vec2 p = vLocal.xy - vec2(0., .045);
      float r = length(p);
      float ring = smoothstep(.013, .005, abs(r - .098));
      float arcs = smoothstep(.011, .004, abs(fract(r / .03) - .5) * .03) * step(r, .07) * step(.02, r) * step(abs(p.x), p.y * .9);
      float bar = smoothstep(.009, .004, abs(vLocal.y + .175)) * step(abs(vLocal.x), .06);
      glow = vTint.rgb * vTint.a * (ring + arcs * .8 + bar + exp(-abs(r - .098) * 26.) * .16);
    }
  }`,
    })
    this.wave = set.mesh(new THREE.PlaneGeometry(3.4, 3.4), {
      airy: true,
      uniforms: { uWaving: this.waving },
      tools: "uniform float uWaving;",
      paint: /* glsl */ `
  float r = length(vUv - .5) * 2.;
  float w = uWaving;
  alpha = (1. - w) * (1. - w) * (smoothstep(.09, 0., abs(r - w)) + .25 * smoothstep(w, 0., r));
  colour = vec3(0.); shine = 0.; glow = vec3(.12, .8, .46) * .8;`,
      options: { transparent: true, depthWrite: false },
    })
    this.wave.renderOrder = 6
  }

  /** Put the floors in, one at a time, because the discs are still moving while this happens. */
  async furnish() {
    const { set } = this
    for (const [i, role] of roles.entries()) {
      await rest()
      const group = new THREE.Group()
      group.position.y = -i * PITCH
      set.floor.add(group)
      set.into = group
      const tint = rgb(role.strap)
      this.shell(i, tint)
      await rest()
      this.stories.push({ group, floor: new PLAN[i](set, tint), t: 0, on: false })
      set.into = set.floor
    }
  }

  /** The walls, the slab and the name of one floor. */
  private shell(i: number, tint: THREE.Color) {
    const { set } = this
    const { w, h, d } = ROOM
    const full = w + PILLAR + EDGE
    const middle = (EDGE - PILLAR) / 2
    const front = d / 2 + 0.06
    const shell = boxes(set, 14, 0.012)
    shell.put(0, h / 2, -d / 2 - 0.06, w, h, 0.12, PLASTER)
    shell.put(0, -0.04, 0, w, 0.06, d, PLASTER)
    shell.put(-w / 2 - PILLAR / 2, h / 2, 0, PILLAR, h + 0.04, d + 0.12, STONE)
    shell.put(w / 2 + EDGE / 2, h / 2, 0, EDGE, h + 0.04, d + 0.12, STONE)
    shell.put(middle, h + SLAB / 2, 0.02, full + 0.1, SLAB, d + 0.3, STONE)
    // Steel where the parts meet, and round the opening.
    shell.put(middle, h + 0.012, 0.022, full + 0.1, 0.024, d + 0.3, IRON)
    shell.put(middle, h + SLAB - 0.012, 0.022, full + 0.1, 0.024, d + 0.3, IRON)
    for (const x of [-w / 2, w / 2]) shell.put(x, h / 2, front + 0.01, 0.035, h, 0.05, IRON)
    // The track with its spotlights.
    shell.put(0, h - 0.05, SPOTS.z, 4.4, 0.03, 0.04, IRON)
    for (const x of SPOTS.x) shell.put(x, SPOTS.y + 0.04, SPOTS.z, 0.09, 0.17, 0.09, IRON)
    // A skirting board.
    shell.put(0, 0.05, -d / 2 + 0.012, w, 0.1, 0.024, IRON)
    shell.done()

    // The wall at the back is the company's colour, in panels. The one at the side is plain plaster.
    const wall = set.mesh(new THREE.PlaneGeometry(w, h), {
      airy: true,
      paint: /* glsl */ `
  float across = vLocal.x / .675;
  float seam = 1. - smoothstep(0., .012, abs(fract(across + .5) - .5) * .675);
  colour = vec3(${numbers(tint.clone().lerp(PLASTER, 0.3).multiplyScalar(0.8))}) * (.97 + .06 * hash(vec2(floor(across), 1.))) * (1. - .4 * seam);
  shine = .3; rough = .5;`,
    })
    wall.position.set(0, h / 2, -d / 2 + 0.002)
    const side = set.mesh(new THREE.PlaneGeometry(d, h).rotateY(-Math.PI / 2), {
      airy: true,
      paint: `colour = vec3(${numbers(PLASTER.clone().lerp(tint, 0.16))}); shine = .2; rough = .5;`,
    })
    side.position.set(w / 2 - 0.004, h / 2, 0)
    const ground = set.mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), { airy: true, uniforms: { uFinish: { value: FINISH[i] } }, tools: BOARDS, paint: "colour = finish(vLocal.xz); shine = .7; rough = .3;" })
    ground.position.y = 0.002
    // The glass at the front only shows by what it mirrors.
    const glass = set.mesh(new THREE.PlaneGeometry(w, h), {
      airy: true,
      paint: /* glsl */ `
  float slant = vUv.x * 1.7 - vUv.y * .55 + ${(i * 0.23).toFixed(2)};
  float band = smoothstep(.62, .7, fract(slant)) * (1. - smoothstep(.86, .9, fract(slant))) + .6 * smoothstep(.1, .12, fract(slant)) * (1. - smoothstep(.16, .18, fract(slant)));
  colour = vec3(0.); shine = 0.; glow = vec3(1.);
  alpha = band * mix(.075, .03, dusk) * (.35 + .65 * vUv.y);`,
      options: { transparent: true, depthWrite: false },
    })
    glass.position.set(0, h / 2, front + 0.02)
    glass.renderOrder = 5
    const map = words(roles[i].org, { size: 74, weight: 640, wide: 1024, high: 96 })
    const sign = set.mesh(new THREE.PlaneGeometry(4.6, 0.43), {
      airy: true,
      uniforms: { uMap: { value: map }, uOn: this.set.lit },
      tools: "uniform sampler2D uMap;",
      paint: /* glsl */ `
  alpha = texture2D(uMap, vUv).r;
  float on_ = uLit[${i}];
  vec3 tone = vec3(${tint.toArray().map((v) => v.toFixed(4))});
  colour = mix(vec3(.05, .055, .065), tone * .62, on_) * (1. - dusk);
  glow = mix(vec3(.3, .32, .36), mix(tone, vec3(1.), .55) * 1.1, on_) * dusk;
  shine = 0.;`,
      options: { transparent: true, depthWrite: false },
    })
    this.names.push(sign)
    sign.position.set(middle, h + SLAB / 2, d / 2 + 0.185)
    sign.renderOrder = 4
  }

  /** The roof and the street. */
  private outside() {
    const { set } = this
    const { w, h, d } = ROOM
    const full = w + PILLAR + EDGE
    const middle = (EDGE - PILLAR) / 2
    const top = PITCH
    const street = -(STORIES - 1) * PITCH
    const still = boxes(set, 64, 0.015)
    // A roof terrace: decking behind a thin rail, two long planters, and the plant for the air in a slatted box.
    still.put(middle, top + 0.02, 0, full - 0.1, 0.04, d, "#b9a58c")
    for (const z of [d / 2 + 0.1, -d / 2 - 0.1]) still.put(middle, top + 0.46, z, full + 0.06, 0.025, 0.025, IRON)
    for (const x of [middle - full / 2, middle + full / 2]) still.put(x, top + 0.46, 0, 0.025, 0.025, d + 0.2, IRON)
    for (let i = 0; i <= 8; i++) for (const z of [d / 2 + 0.1, -d / 2 - 0.1]) still.put(middle - full / 2 + (full * i) / 8, top + 0.23, z, 0.018, 0.46, 0.018, IRON)
    still.put(1.45, top + 0.34, -0.55, 1.7, 0.6, 1.0, "#d5d6d6")
    for (let i = 0; i < 9; i++) still.put(0.7 + i * 0.19, top + 0.34, -0.035, 0.05, 0.56, 0.03, "#9a9d9f")
    still.put(-2.0, top + 0.14, 0.75, 1.5, 0.24, 0.42, IRON)
    still.put(0.15, top + 0.14, 0.75, 1.5, 0.24, 0.42, IRON)
    still.put(-2.3, top + 0.16, -0.5, 1.0, 0.05, 0.32, "#8a6b4b")
    for (const x of [-2.7, -1.9]) still.put(x, top + 0.08, -0.5, 0.05, 0.12, 0.28, IRON)
    // The pavement the model stands on, with two lamps and a bench.
    still.put(middle, street - 0.11, 0.95, full + 0.9, 0.18, d + 2.4, "#d9d8d5")
    still.put(middle, street - 0.27, 0.95, full + 1.1, 0.14, d + 2.6, "#3a3d44")
    for (const x of [-2.95, 2.2]) {
      still.put(x, street + 0.72, 2.0, 0.035, 1.5, 0.035, IRON)
      still.put(x + 0.13, street + 1.47, 2.0, 0.3, 0.03, 0.05, IRON)
      still.put(x + 0.2, street + 1.45, 2.0, 0.15, 0.02, 0.045, "#ffe2b0", 1.6)
    }
    still.put(0.1, street + 0.22, 2.2, 1.0, 0.045, 0.26, "#8a6b4b")
    for (const x of [-0.3, 0.5]) still.put(x, street + 0.1, 2.2, 0.04, 0.2, 0.22, IRON)
    still.done()

    // Trees as they are on a model: a stem, and a loose ball of small leaves.
    const spots = [
      [-3.5, street, 1.5, 1.5],
      [2.95, street, 1.7, 1.3],
      ...[-2.55, -2.05, -1.5].map((x, i) => [x, top + 0.24, 0.75, 0.52 + (i % 2) * 0.12]),
      ...[-0.4, 0.1, 0.65].map((x, i) => [x, top + 0.24, 0.75, 0.6 - (i % 2) * 0.12]),
    ]
    const stems = new Many(set, new THREE.CylinderGeometry(0.5, 0.7, 1, 8), spots.length, { paint: "shine = .2;" })
    const leaves = new Many(set, new THREE.IcosahedronGeometry(0.5, 1), spots.length * LEAVES, { paint: "shine = .15; colour *= .72 + .5 * smoothstep(-.5, .5, vLocal.y / vSize.y);" })
    const [sage, moss] = [rgb("#8fa585"), rgb("#5d7a5f")]
    spots.forEach(([x, y, z, tall], i) => {
      stems.place(i, x, y + tall * 0.25, z).size(i, tall * 0.03, tall * 0.5, tall * 0.03).tint(i, rgb("#6b5a48"))
      for (let k = 0; k < LEAVES; k++) {
        const [a, r] = [k * 2.4, Math.sqrt(chance(k + i * 31)) * 0.23 * tall]
        const up = (k / LEAVES - 0.5) * 2
        const wide = Math.sqrt(1 - up * up * 0.9)
        leaves
          .place(i * LEAVES + k, x + Math.cos(a) * r * wide, y + tall * (0.68 + up * 0.24), z + Math.sin(a) * r * wide)
          .size(i * LEAVES + k, tall * (0.055 + chance(k * 3 + i) * 0.055))
          .tint(i * LEAVES + k, sage.clone().lerp(moss, chance(k + i * 7)))
      }
    })
    stems.flush()
    leaves.flush()
  }

  /** Fit the building into what the passes leave of the hall, which is everything right of `from`. */
  fit(view: View, hall: Hall, from: number) {
    const z = -2.4
    const far = (DISTANCE - z) / DISTANCE
    const [left, right] = view.tall ? [0.022 * view.w, view.w * 1.035] : [from, view.w - (view.w - hall.left) * 0.085]
    const full = ROOM.w + PILLAR + EDGE
    const wide = (right - left) / view.unit
    const high = (hall.bottom - hall.top) / view.unit
    this.size = Math.min((wide * far) / (full * 1.02), (high * far * (view.tall ? 0.62 : 0.66)) / ROOM.h)
    const middle = (left + right) / 2
    const y = view.tall ? hall.bottom - (ROOM.h * this.size * view.unit) / far / 2 - 34 : mix(hall.top, hall.bottom, 0.5)
    this.pivot.set(view.x(middle) * far, view.y(y) * far, z)
    this.set.around(this.pivot)
    // On phones the passes hang above the room and cover its left side, so what they would hide moves over.
    this.hook = view.tall ? [-ROOM.w / 2 - PILLAR * 0.4, 2.2] : [-ROOM.w / 2 - PILLAR * 0.45, 1.85]
    for (const n of this.names) {
      n.position.x = (EDGE - PILLAR) / 2 + (view.tall ? 1.34 : 0)
      n.scale.setScalar(view.tall ? 0.78 : 0.86)
    }
  }

  /** The floor that waits to be opened, or null. */
  get asks() {
    const i = Math.round(this.ride)
    const s = this.stories[i]
    return s && !s.on && Math.abs(this.ride - i) < 0.14 ? i : null
  }
  /** Someone has held their pass to the reader. */
  tap(i: number) {
    const s = this.stories[i]
    s.on = true
    s.t = 0
    this.tapped = 0
    this.wave.position.set(...this.reader(i))
    this.wave.position.z += 0.08
  }

  update(dt: number, time: number, ride: number, showing: boolean) {
    this.risen = showing ? damp(this.risen, 1, 4, dt) : 0
    this.ride = ride - (1 - this.risen) * 1.5
    const { set, stories, size } = this
    const on = showing && this.ride > -1.45 && this.ride < STORIES + 0.95
    set.floor.visible = on
    if (!on) {
      for (const s of stories) this.shut(s)
      set.lit.value.fill(0)
      return false
    }
    set.lamp.value.copy(light.uLamp.value)
    const { floor } = set
    floor.scale.setScalar(size)
    floor.quaternion.copy(this.turn)
    at.set((PILLAR - EDGE) / 2, this.ride * PITCH - ROOM.h / 2, 0).multiplyScalar(size)
    floor.position.copy(this.pivot).add(at.applyQuaternion(this.turn))
    floor.updateMatrixWorld()
    set.home.value.copy(floor.matrixWorld).invert()

    stories.forEach((s, i) => {
      const away = Math.abs(i - this.ride)
      s.group.visible = away < 1.6
      if (away > 1.35 && s.on) this.shut(s)
      if (s.on) s.t += dt
      // Lamps that catch, falter once and stay on.
      set.lit.value[i] = s.on ? smooth(0, 0.12, s.t) * (1 - 0.6 * smooth(0.16, 0.2, s.t) * (1 - smooth(0.2, 0.42, s.t))) : damp(set.lit.value[i], 0, 6, dt)
      if (s.group.visible) s.floor.update(s.t, time)

      const [x, y, z] = this.reader(i)
      const waiting = 0.55 + 0.45 * Math.sin(time * 4)
      this.readers.place(i * 2, x, y, z).size(i * 2, 0.36, 0.54, 0.05).tint(i * 2, s.on ? GREEN : AMBER, s.on ? 1.5 : 0.5 + waiting * 0.8)
      this.readers.place(i * 2 + 1, x, y, z - 0.03).size(i * 2 + 1, 0.4, 0.58, 0.04).tint(i * 2 + 1, METAL)
    })
    this.readers.flush()
    this.tapped += dt
    this.waving.value = clamp(this.tapped / 0.7)
    this.wave.visible = this.tapped < 0.7
    const near = clamp(Math.round(this.ride), 0, STORIES - 1)
    this.door.set(...this.reader(near)).applyMatrix4(floor.matrixWorld)
    return true
  }
  private reader(i: number) {
    return [this.hook[0], this.hook[1] - i * PITCH, ROOM.d / 2 + 0.12] as const
  }
  private shut(s: Story) {
    s.on = false
    s.t = 0
  }
}
const at = new THREE.Vector3()
const METAL = rgb("#9fa4ab")
