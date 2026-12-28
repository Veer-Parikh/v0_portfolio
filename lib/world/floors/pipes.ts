import * as THREE from "three"
import { chance } from "../math"
import { block, Many, rgb, span } from "../tales/set"
import { boxes, Folk, WEAR, type Floor, type House } from "./house"

/*
 * Branding Catalyst. What is behind two finished products: requests roll through sign-in, down to the
 * database and up again to a screen, on a line of their own for each project.
 */

const BALLS = 15
const HUES = [rgb("#ec7d55"), rgb("#ecbf5a")]
/** Sign-in, and the drums with the data, for the back line and the front one. */
const GATE = [
  [-1.72, 1.78, -0.72],
  [-1.72, 1.12, 0.5],
] as const
const DRUM = [
  [-0.35, 0.52, -0.72],
  [0.15, 0.42, 0.5],
] as const
const SCREEN = [
  [1.72, 2.12, -0.95],
  [1.95, 0.98, 0.35],
] as const
const line = (points: number[][]) => new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, "centripetal")
const LINES = [
  line([[-2.3, 2.86, -0.72], [-2.18, 2.3, -0.72], [-1.72, 1.78, -0.72], [-1.0, 1.52, -0.72], [-0.42, 1.36, -0.72], [-0.35, 0.95, -0.72], [-0.35, 0.3, -0.72], [0.15, 0.22, -0.72], [0.62, 0.55, -0.72], [0.72, 1.4, -0.75], [0.95, 2.02, -0.85], [1.4, 2.14, -0.95]]),
  line([[-2.3, 2.0, 0.5], [-2.16, 1.5, 0.5], [-1.72, 1.12, 0.5], [-0.9, 0.98, 0.5], [-0.05, 1.04, 0.5], [0.15, 0.8, 0.5], [0.15, 0.24, 0.5], [0.6, 0.18, 0.5], [0.98, 0.42, 0.48], [1.12, 0.82, 0.42], [1.55, 0.98, 0.36]]),
]
/** Where along each line sign-in is. */
const CHECK = [0.27, 0.27]
const at = new THREE.Vector3()

export default class Pipes implements Floor {
  private balls: Many
  private gates: Many
  private drums: Many
  private screens: Many
  private folk: Folk
  private u = { uBuilt: { value: new THREE.Vector2() } }

  constructor(set: House, tint: THREE.Color) {
    const still = boxes(set, 14)
    SCREEN.forEach(([x, y, z], i) => still.put(x, y, z - 0.05, i ? 1.02 : 1.36, i ? 0.74 : 0.94, 0.07, "#0f1a20"))
    still.put(SCREEN[1][0], 0.3, 0.3, 0.04, 0.6, 0.04, "#8d9198")
    still.put(SCREEN[1][0], 0.03, 0.3, 0.42, 0.025, 0.3, "#8d9198")
    for (const [k, s] of [
      [0, 0.12],
      [0, 0.42],
      [0, 0.8],
      [1, 0.12],
      [1, 0.42],
    ]) {
      LINES[k].getPointAt(s, at)
      still.put(at.x, at.y / 2 - 0.06, at.z, 0.022, at.y - 0.12, 0.022, "#3a3f47")
    }
    still.done()
    for (const path of LINES) {
      const pipe = set.mesh(new THREE.TubeGeometry(path, 90, 0.118, 12), {
        airy: true,
        paint: /* glsl */ `
  float edge = 1. - abs(dot(n, v));
  colour = vec3(.62, .86, .96);
  alpha = .16 + .62 * edge * edge;
  rough = .04; shine = 1.2;`,
        options: { transparent: true, depthWrite: false },
      })
      pipe.renderOrder = 3
    }
    this.balls = new Many(set, new THREE.SphereGeometry(0.5, 14, 10), BALLS * 2, { paint: "shine = .6;" })
    this.gates = new Many(set, block(), 2, {
      round: 0.06,
      paint: /* glsl */ `
  shine = .6;
  float ok = vTint.a;
  colour = vec3(.93, .96, .97); glow = vec3(0.);
  if (vFace.z > .5) {
    // A padlock that is shut until someone is let in.
    vec2 p = vLocal.xy;
    float body = step(max(abs(p.x) - .095, abs(p.y + .05) - .075), 0.);
    vec2 b = p - vec2(0., .03 + ok * .035);
    float bow = step(abs(length(b) - .065), .017) * step(0., b.y) + step(abs(abs(b.x) - .065), .017) * step(b.y, 0.) * step(-.05, b.y) * step(ok * .5, step(b.x, 0.) + (1. - ok));
    vec3 c = mix(vec3(1., .3, .12), vec3(.03, .7, .32), ok);
    float ink = max(body, min(1., bow));
    colour = mix(colour, c, ink);
    glow = c * ink * .7;
  }`,
    })
    this.drums = new Many(set, new THREE.CylinderGeometry(0.5, 0.5, 1, 36), 6, { paint: "shine = .8; colour *= .82 + .18 * step(-.3, vLocal.y / vSize.y);" })
    this.screens = new Many(set, block(), 2, {
      round: 0.02,
      uniforms: this.u,
      tools: "uniform vec2 uBuilt;",
      paint: /* glsl */ `
  // Each page fills in as its requests come through.
  vec2 q = vLocal.xy / vSize.xy + .5;
  float built = vTint.a < .5 ? uBuilt.x : uBuilt.y;
  vec3 tone = vTint.rgb;
  float row = floor((1. - q.y) * 6.);
  vec2 f = vec2(q.x, fract((1. - q.y) * 6.));
  float has = smoothstep(row / 6., row / 6. + .1, built);
  float wide = row < .5 ? .94 : vTint.a < .5 ? .5 : .94;
  float part_ = step(.06, q.x) * step(q.x, wide) * step(.16, f.y) * step(f.y, .84);
  float side = step(.56, q.x) * step(q.x, .94) * step(1., row) * step(vTint.a, .5) * step(.16, f.y + step(1.5, row)) * step(f.y - step(row, 3.5), .84) * step(row, 4.5);
  vec3 page_ = vec3(.93, .97, .98);
  vec3 c = row < .5 ? tone : mix(vec3(.55, .68, .74), tone, step(.7, hash(vec2(row, vTint.a))));
  colour = mix(page_, c, part_ * has);
  colour = mix(colour, tone * .8, side * smoothstep(.45, .6, built));
  if (vFace.z < .5) colour = vec3(.05, .08, .1);
  glow = colour * .55 * step(.5, vFace.z);
  shine = .5;`,
    })
    this.folk = new Folk(set, 1, tint)
  }

  update(t: number, time: number) {
    for (let k = 0; k < 2; k++) {
      let open = 0
      let busy = 0
      for (let j = 0; j < BALLS; j++) {
        const i = k * BALLS + j
        // They set off one after another, not quite evenly, and keep coming round.
        const s = Math.max(0, t - 0.3 - k * 0.25) * 0.17 - (j + chance(i) * 0.35) / BALLS
        const on = s >= 0
        const along = s % 1
        LINES[k].getPointAt(Math.min(1, Math.max(0, along)), at)
        const fade = Math.min(1, along * 14, (1 - along) * 14)
        this.balls.place(i, at.x, at.y, at.z).size(i, on ? 0.155 * fade : 0).tint(i, HUES[k], 0.65)
        if (on && Math.abs(along - CHECK[k]) < 0.03) open = 1
        if (on && Math.abs(along - 0.5) < 0.05) busy = 1
      }
      const [gx, gy, gz] = GATE[k]
      this.gates.place(k, gx, gy + 0.02, gz + 0.17).size(k, 0.42, 0.46, 0.08).tint(k, HUES[k], open)
      const [x, y, z] = DRUM[k]
      for (let d = 0; d < 3; d++) {
        const lift = busy * Math.max(0, Math.sin(time * 9 - d * 1.2)) * 0.03
        this.drums.place(k * 3 + d, x, 0.13 + d * 0.235 + lift, z).size(k * 3 + d, 0.74, 0.2, 0.62).tint(k * 3 + d, d === 1 ? HUES[k] : PALE, 0.1)
      }
      const [sx, sy, sz] = SCREEN[k]
      this.screens.place(k, sx, sy, sz).size(k, k ? 0.92 : 1.24, k ? 0.64 : 0.82, 0.05).tint(k, HUES[k], k)
    }
    this.balls.flush()
    this.gates.flush()
    this.drums.flush()
    this.screens.flush()
    this.u.uBuilt.value.set(span(t, 5, 9), span(t, 5.4, 9.4))
    this.folk.veerAt(-0.85, 0, 1.0, 1.34, Math.sin(time * 0.9) * 0.012, 0.35)
    this.folk.stand(0, 1.12, 0, 1.02, 1.3, WEAR[1], Math.sin(time * 0.8 + 2) * 0.012, 2.5)
    this.folk.flush()
  }
}
const PALE = rgb("#e6f2f6")
