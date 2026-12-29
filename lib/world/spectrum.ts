import * as THREE from "three"
import { tools } from "../tools"
import { Fan, type LightScore } from "./fan"
import { easeOut, mix, smooth } from "./math"
import { light } from "./light"

/*
 * White light on the skill disc, and the colours that come off it. Every ray is a thin strip that adds its
 * light to the picture, so it costs no more than the part of the screen it covers.
 */

/** Drawn as light: any number of these on top of one another gets brighter, and never flat white all at once. */
const GLOW: THREE.ShaderMaterialParameters = {
  depthTest: false,
  depthWrite: false,
  transparent: true,
  side: THREE.DoubleSide,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcColorFactor,
}
/** From CSS pixels to the screen, and what hangs in the air for the light to show. */
const AIR = /* glsl */ `
uniform vec3 uScreen;
uniform float uTime, uUnit;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float cloud(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y);
}
/* Haze that drifts, around 1. */
float haze(vec2 p) {
  p /= uUnit;
  float a = cloud(p * 4. + vec2(-uTime * .06, uTime * .025)) * .65 + cloud(p * 9. + vec2(uTime * .05, -uTime * .06)) * .35;
  return .3 + 1.5 * a * a * 2.;
}
/* Specks that are only seen where light falls on them. */
float dust(vec2 p) {
  float seen = 0.;
  for (float k = 0.; k < 2.; k++) {
    vec2 g = p / uUnit * (38. + k * 30.) + vec2(uTime * (.26 + k * .1), -uTime * .16 + k * 9.);
    vec2 id = floor(g);
    vec2 off = (vec2(hash(id + 3.1), hash(id + 8.7)) - .5) * .7;
    seen += step(.62, hash(id)) * smoothstep(.085, 0., length(fract(g) - .5 - off)) * (.5 + .5 * sin(uTime * 2. + hash(id) * 40.));
  }
  return seen;
}
vec4 shown(vec3 c, vec2 p) {
  c = 1. - exp(-c * 1.35);
  return vec4(max(c + (hash(p + fract(uTime)) - .5) / 220. * step(.002, max(c.r, max(c.g, c.b))), 0.), 1.);
}
`
const PLACE = "gl_Position = vec4(at.x / uScreen.x * 2. - 1., 1. - at.y / uScreen.y * 2., 0., 1.);"

/** The rays, then the beam that comes in, and the bright place where it lands. */
const BEAM = tools.length
const SPOT = BEAM + 1
const COUNT = SPOT + 1

export class Spectrum {
  readonly group = new THREE.Group()
  private strips = new THREE.InstancedBufferGeometry()
  private from = new Float32Array(COUNT * 2)
  private to = new Float32Array(COUNT * 2)
  private tint = new Float32Array(COUNT * 4)
  private wide = new Float32Array(COUNT)
  private air = new THREE.BufferGeometry()
  private corners = new Float32Array((tools.length - 1) * 9)
  private hues = new Float32Array((tools.length - 1) * 9)
  private unit = { value: 1 }
  /** Where the light lands on the disc as it stands right now. */
  readonly at = { x: 0, y: 0 }

  constructor() {
    const { strips, air } = this
    strips.setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3))
    strips.setIndex([0, 1, 2, 0, 2, 3])
    for (const [name, data, size] of [["aFrom", this.from, 2], ["aTo", this.to, 2], ["aTint", this.tint, 4], ["aWide", this.wide, 1]] as const) strips.setAttribute(name, new THREE.InstancedBufferAttribute(data, size).setUsage(THREE.DynamicDrawUsage))
    strips.instanceCount = COUNT
    air.setAttribute("position", new THREE.BufferAttribute(this.corners, 3).setUsage(THREE.DynamicDrawUsage))
    air.setAttribute("aHue", new THREE.BufferAttribute(this.hues, 3).setUsage(THREE.DynamicDrawUsage))
    const uniforms = { uScreen: light.uScreen, uTime: light.uTime, uUnit: this.unit }

    const fog = new THREE.Mesh(
      air,
      new THREE.ShaderMaterial({
        ...GLOW,
        uniforms,
        vertexShader: `uniform vec3 uScreen;\nattribute vec3 aHue;\nvarying vec3 vHue;\nvarying vec2 vAt;\nvarying float vFar;\nvoid main() { vec2 at = position.xy; vHue = aHue; vAt = at; vFar = position.z; ${PLACE} }`,
        fragmentShader: /* glsl */ `
${AIR}
varying vec3 vHue;
varying vec2 vAt;
varying float vFar;
void main() {
  vec3 c = vHue * haze(vAt) * exp(-vFar * 1.7) * (1. - smoothstep(.5, .95, vFar)) * .2;
  gl_FragColor = shown(c + c * dust(vAt) * 5., gl_FragCoord.xy);
}`,
      }),
    )
    fog.renderOrder = 12
    const rays = new THREE.Mesh(
      strips,
      new THREE.ShaderMaterial({
        ...GLOW,
        uniforms,
        vertexShader: /* glsl */ `
uniform vec3 uScreen;
attribute vec2 aFrom, aTo;
attribute vec4 aTint;
attribute float aWide;
varying vec4 vTint;
varying vec2 vAt;
varying vec2 vOn;
varying float vLong;
varying float vWide;
void main() {
  vec2 way = aTo - aFrom;
  vLong = length(way);
  way = vLong > .5 ? way / vLong : vec2(1., 0.);
  // Room round it for the glow. Dark ones are not drawn at all.
  float room = aWide * 11. * step(.002, aTint.a);
  vOn = vec2(mix(-room, vLong + room, position.x), position.y * room);
  vec2 at = aFrom + way * vOn.x + vec2(-way.y, way.x) * vOn.y;
  vTint = aTint;
  vWide = aWide;
  vAt = at;
  ${PLACE}
}`,
        fragmentShader: /* glsl */ `
${AIR}
varying vec4 vTint;
varying vec2 vAt;
varying vec2 vOn;
varying float vLong;
varying float vWide;
void main() {
  float along = clamp(vOn.x / max(vLong, 1.), 0., 1.);
  float d = length(vec2(vOn.x - clamp(vOn.x, 0., vLong), vOn.y));
  float w = vWide * (.4 + .9 * along);
  float edge = smoothstep(vWide * 11., vWide * 5., d);
  float fog = haze(vAt);
  float lit = exp(-d * d / (w * w)) * 1.3 + exp(-d * d / (w * w * 18.)) * .2 * fog + w / (d + w * 3.) * .075 * fog * edge;
  // It ends in a small round light of its own.
  float end = length(vec2(vOn.x - vLong, vOn.y)) / (vWide * 2.7);
  lit += exp(-end * end) * .85;
  vec3 c = vTint.rgb * vTint.a * lit * edge;
  gl_FragColor = shown(c + c * dust(vAt) * 1.6, gl_FragCoord.xy);
}`,
      }),
    )
    rays.renderOrder = 13
    for (const m of [fog, rays]) {
      m.frustumCulled = false
      this.group.add(m)
    }
    this.group.visible = false
  }

  /** `at` has to be where the light lands before this. Returns whether there is any. */
  update(s: LightScore, fan: Fan) {
    const on = s.beam > 0 && s.through < 0.2
    this.group.visible = on
    if (!on) return false
    const { at, from, to, tint, wide, corners, hues } = this
    const { rays, unit, lamp } = fan
    this.unit.value = unit
    const white = 1 - smooth(0.25, 0.85, s.split) * (1 - s.join)
    const gone = 1 - smooth(0.55, 1, s.join)
    rays.forEach((ray, i) => {
      const { hue } = tools[i]
      from.set([at.x, at.y], i * 2)
      to.set([ray.x, ray.y], i * 2)
      // All of them lie on one another when they are white, so together they are as bright as one.
      const bright = ray.light * gone * mix(1, 0.16, white)
      tint.set([mix(hue[0], 1, white), mix(hue[1], 0.985, white), mix(hue[2], 0.95, white), bright], i * 4)
      wide[i] = ray.wide
      if (i === rays.length - 1) return
      const next = rays[i + 1]
      const k = i * 9
      const far = (r: { x: number; y: number }) => Math.hypot(r.x - at.x, r.y - at.y) / unit
      corners.set([at.x, at.y, 0, ray.x, ray.y, far(ray), next.x, next.y, far(next)], k)
      const other = tools[i + 1].hue
      // Between an open group and a closed one there is only as much as on the darker side.
      const thick = Math.min(Math.min(2.2, ray.haze) * ray.light, Math.min(2.2, next.haze) * next.light) * (1 - white) * gone
      for (let c = 0; c < 3; c++) {
        hues[k + 3 + c] = hue[c] * thick
        hues[k + 6 + c] = other[c] * thick
        hues[k + c] = (hues[k + 3 + c] + hues[k + 6 + c]) / 2
      }
    })
    const come = easeOut(s.beam)
    const landed = smooth(0.86, 1, s.beam) * gone
    from.set([lamp.x, lamp.y], BEAM * 2)
    to.set([mix(lamp.x, at.x, come), mix(lamp.y, at.y, come)], BEAM * 2)
    tint.set([1, 0.985, 0.95, 1.5 * gone], BEAM * 4)
    wide[BEAM] = unit * 0.0022
    from.set([at.x, at.y], SPOT * 2)
    to.set([at.x, at.y], SPOT * 2)
    tint.set([1, 0.985, 0.95, 1.1 * landed], SPOT * 4)
    wide[SPOT] = unit * 0.0092
    for (const k of ["aFrom", "aTo", "aTint", "aWide"]) this.strips.attributes[k].needsUpdate = true
    for (const k of ["position", "aHue"]) this.air.attributes[k].needsUpdate = true
    return true
  }
}
