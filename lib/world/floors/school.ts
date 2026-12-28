import * as THREE from "three"
import { chance } from "../math"
import { block, ease, Many, pop, rgb, Sign } from "../tales/set"
import { boxes, Folk, ROOM, WEAR, type Floor, type House } from "./house"

/*
 * SVKM Schools Project. The room its servers stand in, and five thousand pins on the floor: one for
 * everyone who uses the system. They are really all there.
 */

export const USERS = 5000
const RACKS = [-1.95, -1.25, -0.55]
const MIDDLE = [-1.25, -0.55] as const

export default class School implements Floor {
  private u = { uSince: { value: 0 } }
  private folk: Folk
  private sign: Sign
  private pins: THREE.Mesh

  constructor(set: House, tint: THREE.Color) {
    const still = boxes(set, 4)
    still.put(-1.0, 0.05, -0.92, 3.1, 0.1, 0.9, "#c9cfcb")
    still.done()
    const racks = new Many(set, block(), RACKS.length, {
      round: 0.03,
      uniforms: this.u,
      tools: "uniform float uSince;",
      paint: /* glsl */ `
  shine = .8;
  if (vFace.z > .5) {
    vec2 q = vLocal.xy / vSize.xy + .5;
    vec2 cell = vec2(floor(q.x * 9.), floor(q.y * 17.));
    vec2 f = fract(vec2(q.x * 9., q.y * 17.));
    float slot = step(.14, f.y) * step(.06, q.x) * step(q.x, .94);
    colour = mix(vec3(.018, .022, .026), vec3(.05, .06, .068), slot);
    float lamp = step(.3, f.x) * step(f.x, .7) * step(.36, f.y) * step(f.y, .72) * step(.5, cell.x) * step(cell.x, 7.5);
    float busy = step(.45, fract(hash(cell + vTint.a * 9.) + uTime * (.4 + hash(cell + 2.) * 1.6)));
    float here = step(cell.y / 17., uSince * 1.4);
    glow = mix(vec3(.05, .9, .5), vec3(1., .72, .2), step(.8, hash(cell + 5.))) * lamp * busy * here * 1.5;
  } else glow = vec3(0.);`,
    })
    RACKS.forEach((x, i) => racks.place(i, x, 1.12, -0.95).size(i, 0.62, 2.04, 0.6).tint(i, rgb("#20262c"), 0.1 + i * 0.3))
    racks.flush()

    // Laid out in rows that are a little out of line, nearest to the servers first.
    const places: [x: number, z: number, far: number][] = []
    const step = 0.048
    for (let z = -ROOM.d / 2 + 0.06; z < ROOM.d / 2 - 0.04; z += step)
      for (let x = -ROOM.w / 2 + 0.06; x < ROOM.w / 2 - 0.05; x += step) {
        if (x < 0.58 && z < -0.44) continue
        const [px, pz] = [x + (chance(x * 91 + z * 17) - 0.5) * 0.03, z + (chance(x * 13 + z * 71) - 0.5) * 0.03]
        places.push([px, pz, Math.hypot(px - MIDDLE[0], pz - MIDDLE[1])])
      }
    places.sort((a, b) => a[2] - b[2])
    // Thinned out evenly, so that they are exactly as many as they should be.
    const count = Math.min(USERS, places.length)
    const at = new Float32Array(count * 4)
    for (let i = 0; i < count; i++) {
      const [x, z, far] = places[Math.floor((i * places.length) / count)]
      at.set([x, z, far, chance(i + 0.5)], i * 4)
    }
    const pin = new THREE.CylinderGeometry(0.4, 1, 1, 5, 1).translate(0, 0.5, 0)
    const g = new THREE.InstancedBufferGeometry()
    g.index = pin.index
    for (const k of ["position", "normal", "uv"]) g.setAttribute(k, pin.attributes[k])
    g.setAttribute("aPin", new THREE.InstancedBufferAttribute(at, 4))
    g.instanceCount = count
    this.pins = set.mesh(g, {
      airy: true,
      uniforms: this.u,
      head: "attribute vec4 aPin;\nuniform float uSince, uTime;\nvarying vec2 vPin;",
      move: /* glsl */ `
  float since = uSince - .35 - aPin.z * .62;
  float up = clamp(since * 3.2, 0., 1.);
  up *= 1. + .5 * exp(-since * 4.) * step(0., since);
  // News from the servers runs through them.
  float wave = pow(max(0., sin(aPin.z * 2.6 - uTime * 2.1)), 14.);
  vPin = vec2(aPin.w, wave * step(1., since));
  p = vec3(p.x * .0165 * min(up, 1.), p.y * (.085 + aPin.w * .035) * up, p.z * .0165 * min(up, 1.));
  p += vec3(aPin.x, .006 + vPin.y * .05, aPin.y);`,
      tools: "varying vec2 vPin;",
      paint: /* glsl */ `
  float k = vPin.x * 5.;
  colour = k < 1. ? vec3(.7, .26, .15) : k < 2. ? vec3(.78, .54, .2) : k < 3. ? vec3(.9, .88, .82) : k < 4. ? vec3(.16, .42, .32) : vec3(.14, .24, .46);
  glow = colour * (.12 + vPin.y * 1.1);
  shine = .25;`,
    })
    this.folk = new Folk(set, 3, tint)
    this.sign = new Sign(set, ["5,000+ users"], { w: 1.75, h: 0.46, size: 92, paper: "#f4fbf7", ink: "#1d3a33" })
  }
  /** How many pins there are. */
  get count() {
    return (this.pins.geometry as THREE.InstancedBufferGeometry).instanceCount
  }

  update(t: number, time: number) {
    this.u.uSince.value = t
    this.folk.veerAt(0.2, 0.1, -0.8, 1.34, Math.sin(time * 0.9) * 0.012, 0.2, 0.1)
    // The team, by the servers.
    ;[0.86, 1.34, 1.84].forEach((x, i) => {
      const come = pop(t, 0.5 + i * 0.16, 0.95 + i * 0.16)
      this.folk.stand(i, x, 0.02, -1.08 + (i % 2) * 0.12, 1.3 * come, WEAR[[1, 5, 0][i]], Math.sin(time * 0.8 + i * 1.7) * 0.012, [0.3, -0.1, -0.5][i])
    })
    this.folk.flush()
    const up = pop(t, 2.3, 2.8)
    this.sign.show(up, 1.45, 1.86 + Math.sin(time * 1.1) * 0.03 + ease(t, 2.3, 2.9) * 0.1, -0.3)
  }
}
