import * as THREE from "three"
import { roles } from "../../content"
import { FLOOD, light } from "../light"
import { make } from "../materials"
import { wovenLength } from "../art"
import { RING, RISE, STEP } from "./plan"

/*
 * What the ribbons are made of. Threads run along them, so light is thrown across: bright bands wherever a
 * ribbon turns. Names are woven in, and the last ribbon starts in the colours of the five it is made of.
 */

/** Deeper than the strap printed on a card, since satin shines the colour away. */
function dyed(hex: string) {
  const c = new THREE.Color(hex)
  const { h, s, l } = c.getHSL({ h: 0, s: 0, l: 0 })
  return c.setHSL(h, Math.min(1, s * 1.45 + 0.05), l * 0.96)
}

/** Shared by a ribbon and its shadow: how much of it there is, how high it has been pulled, how a hand on its card bends it, and how low it keeps. */
export type Hanging = { uSquat: { value: number }; uHead: { value: number }; uLift: { value: number }; uPull: { value: THREE.Vector3 }; uRing: { value: number } }
export const hanging = (ring: number): Hanging => ({ uSquat: { value: 0 }, uHead: { value: 0 }, uLift: { value: 0 }, uPull: { value: new THREE.Vector3() }, uRing: { value: ring } })

const BEND = /* glsl */ `
uniform float uLift, uRing, uSquat;
uniform vec3 uPull;
/* The ribbon follows its card, most of all where it hangs. */
vec3 bend(vec3 p, float far) {
  float d = (far - uRing) / 1.5;
  p.y -= max(p.y - p.x * ${(RISE / STEP).toFixed(5)} - ${(RING + 0.4).toFixed(2)}, 0.) * uSquat;
  return p + uPull * exp(-d * d) + vec3(0., uLift, 0.);
}`

export const satin = (names: THREE.IUniform<THREE.Texture>, k: number, role: number, stripes: number[] | null, hung: Hanging) =>
  make(
    /* glsl */ `
varying vec3 vAlong, vShade;
uniform sampler2D uNames;
uniform vec3 uInk, uStripes[5];
uniform float uRow, uLong, uHead, uRing, uWoven;
float grain(float n) { return fract(sin(n * 91.7) * 43758.5453); }
/* Threads catch the light all along the line across them. */
float across(vec3 t, vec3 l, vec3 v, float tight) {
  float along = dot(t, normalize(l + v));
  return pow(max(1. - along * along, 0.), tight);
}
void main() {
  float s = vUv.x, e = vUv.y, wide = vShade.y;
  if (s > uHead) discard;
  float side = gl_FrontFacing ? 1. : -1.;
  vec3 t = normalize(vAlong), n = normalize(vNormal) * side, v = normalize(cameraPosition - vPos);
  vec3 ink = uInk;
  if (uWoven > 0.) {
    // Thread by thread, each at its own moment.
    float thread = floor(e * 60.);
    ink = mix(uStripes[4 - int(clamp(floor(e * 5.), 0., 4.))], uInk, smoothstep(0., .5, s - .25 - grain(thread) * 2.4));
  }
  // Fine ribs across it, seen only from close by.
  float ribs = s * 46.;
  n = normalize(n + t * sin(ribs * 6.2831) * (1. - smoothstep(.15, .5, fwidth(ribs))) * .16);
  float warp = e * wide * 120.;
  vec3 c = ink * (.94 + .06 * sin(warp * 6.2831) * (1. - smoothstep(.15, .5, fwidth(warp))));

  // The name, but not where the ribbon is folded into the clip, nor where it is braided thin.
  float word = side > 0. ? texture2D(uNames, vec2(vShade.z / uLong + .5, 1. - (uRow + 1. - e) / ${roles.length.toFixed(1)})).r : 0.;
  float from = uRing - .55, to = uRing + 2.1;
  word *= 1. - smoothstep(from, from + .5, s) * (1. - smoothstep(to - .5, to, s));
  word *= mix(1. - smoothstep(to + 14., to + 16., s) * smoothstep(.36, .3, wide), smoothstep(2.6, 3., s), uWoven);

  float edge = min(e, 1. - e) * wide, fine = fwidth(edge);
  c *= mix(mix(.62, 1., smoothstep(.17, .155, wide)), 1., smoothstep(.012 - fine, .022 + fine, edge));

  const vec3 KEY = vec3(-.3479, .7952, .497), RIM = vec3(.797, .159, .584), FILL = vec3(-.199, -.398, .896);
  float key = max(dot(n, KEY), 0.), lamp = max(dot(n, normalize(uLamp - vPos)), 0.);
  vec3 body = c * (mix(.4, .16, dusk) + key * mix(.66, .5, dusk) + lamp * mix(.32, .34, dusk)) * (side > 0. ? 1. : .66);
  float sheen = across(t, KEY, v, 34.) * max(dot(n, KEY) * .8 + .35, 0.)
    + across(t, RIM, v, 60.) * max(dot(n, RIM) * .8 + .2, 0.) * .8
    + across(t, FILL, v, 80.) * .25;
  body += (ink * 1.5 + .035) * sheen * mix(.6, .5, dusk) * (1. - word * .6);
  body += studio(reflect(-v, n), .5) * fresnel(dot(n, v), .03) * .16;
  body = mix(body, vec3(.97, .98, 1.) * (.66 + .44 * key + .2 * lamp), word * .94);
  gl_FragColor = vec4(display(body * (1. - vShade.x * .7)), 1.);
}`,
    {
      uNames: names,
      uInk: { value: dyed(roles[role].strap) },
      uStripes: { value: (stripes ?? [role, role, role, role, role]).map((i) => dyed(roles[i].strap)) },
      uWoven: { value: stripes ? 1 : 0 },
      uRow: { value: k },
      uLong: { value: wovenLength(roles[role].org) },
      ...hung,
    },
    {
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
attribute vec3 aAlong, aShade;
varying vec3 vPos, vNormal, vLocal, vLocalNormal, vAlong, vShade;
varying vec2 vUv;
uniform float uTime;
${BEND}
void main() {
  float sway = sin(position.x * .9 - uTime * 1.1) * .035 + sin(position.x * 2.1 + uTime * .8) * .015;
  vec4 p = modelMatrix * vec4(bend(position, uv.x) + vec3(0., sway, sway * 1.4), 1.);
  mat3 m = mat3(modelMatrix);
  vPos = p.xyz;
  vNormal = m * normal;
  vAlong = m * aAlong;
  vLocal = position;
  vLocalNormal = normal;
  vUv = uv;
  vShade = aShade;
  gl_Position = projectionMatrix * viewMatrix * p;
}`,
    },
  )

/** What everything here casts on the wall, softer the further away from it. `uDeep` is how dark that is, up to 1. */
const shadow = (vertexShader: string, shape: string, uniforms: Record<string, THREE.IUniform>) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uScreen: light.uScreen, uTime: light.uTime, uDusk: light.uDusk, uChange: light.uChange, uDeep: { value: 1 }, ...uniforms },
    vertexShader,
    fragmentShader: `${FLOOD}\nuniform float uDeep;\n${shape}\nvoid main() {\n  float a = shape() * uDeep * mix(.42, 1., darkness(place()));\n  if (a < .002) discard;\n  gl_FragColor = vec4(.02, .025, .05, a);\n}`,
  })

export const ribbonShadow = (hung: Hanging, end: number) =>
  shadow(
    /* glsl */ `
attribute vec3 aShade;
varying vec2 vUv;
varying float vFaint;
${BEND}
void main() {
  vUv = uv;
  vFaint = aShade.y;
  vec3 p = bend(position, uv.x);
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(p.xy, position.z, 1.);
}`,
    /* glsl */ `
varying vec2 vUv;
varying float vFaint;
uniform float uHead, uRing, uEnd;
float shape() {
  float e = clamp(1. - abs(vUv.y - .5) * 2., 0., 1.);
  float soft = e * e * (3. - 2. * e);
  // It fades out at its ends, and is broken where the clip holds it.
  return smoothstep(0., 1.6, uHead - vUv.x) * smoothstep(0., 1.5, vUv.x) * smoothstep(0., 2.5, uEnd - vUv.x)
    * smoothstep(.4, 1.4, abs(vUv.x - uRing)) * pow(soft, 1.4) * .34 * vFaint;
}`,
    { ...hung, uEnd: { value: end } },
  )

export const cardShadow = () =>
  shadow(
    "varying vec2 vUv; void main() { vUv = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    /* glsl */ `
varying vec2 vUv;
uniform float uIn;
float shape() {
  vec2 d = max(abs(vUv) - vec2(.35, .42), 0.) / vec2(.65, .58);
  float a = 1. - smoothstep(0., 1., length(d));
  return a * a * .42 * uIn;
}`,
    { uIn: { value: 0 } },
  )
