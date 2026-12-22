import * as THREE from "three"
import { RING } from "./art"
import { DISTANCE } from "./kit"
import { LIGHT, light, VERTEX } from "./light"

type Uniforms = Record<string, THREE.IUniform>
type Print = THREE.IUniform<THREE.Texture>

const HEAD = /* glsl */ `
${LIGHT}
uniform mat4 modelMatrix;
varying vec3 vPos;
varying vec3 vNormal;
varying vec3 vLocal;
varying vec3 vLocalNormal;
varying vec2 vUv;
`
const make = (fragmentShader: string, uniforms: Uniforms = {}, options: THREE.ShaderMaterialParameters = {}) =>
  new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: HEAD + fragmentShader,
    uniforms: { ...light, ...uniforms },
    ...options,
  })
/** Colour already multiplied by its opacity, so highlights stay bright on clear plastic. */
const clear: THREE.ShaderMaterialParameters = { transparent: true, premultipliedAlpha: true }

export const DISC_X = 0.055

/** The black tray, with the round well moulded into it. */
export const plastic = () =>
  make(/* glsl */ `
void main() {
  vec3 ln = vLocalNormal;
  if (ln.z > .9) {
    vec2 q = vLocal.xy - vec2(${DISC_X}, 0.);
    float r = length(q);
    ln.xy -= q / max(r, .01) * (1. - smoothstep(0., .013, abs(r - .626))) * .95;
    ln.x += (1. - smoothstep(0., .008, abs(vLocal.x + .572))) * .8;
  }
  vec3 n = normalize(mat3(modelMatrix) * ln);
  vec3 v = normalize(cameraPosition - vPos);
  vec3 h = reflect(-v, n);
  vec3 c = vec3(.0125, .0135, .016) * shade(n, vPos)
    + studio(h, .14) * fresnel(dot(n, v), .04) * .8
    + glint(h, vPos, 60.) * .1;
  gl_FragColor = vec4(display(c), 1.);
}`)

/** Clear lid. Moulded rails carry uv.x = 2 and read as thicker plastic. */
export const glass = () =>
  make(
    /* glsl */ `
void main() {
  vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1. : -1.);
  vec3 v = normalize(cameraPosition - vPos);
  vec3 h = reflect(-v, n);
  float rail = step(1.5, vUv.x);
  float f = min(fresnel(dot(n, v), .045), mix(.38, .8, rail));
  float a = mix(.02, .3, rail) + f * .35;
  vec3 c = studio(h, .035) * f
    + (glint(h, vPos, 900.) * .8 + glint(h, vPos, 60.) * .04)
    + vec3(.86, .9, .96) * shade(n, vPos) * rail * .2;
  gl_FragColor = vec4(veil(c, vec3(.13), a), a);
}`,
    {},
    { ...clear, depthWrite: false },
  )

export const print = (map: Print) =>
  make(
    /* glsl */ `
uniform sampler2D map;
void main() {
  vec3 n = normalize(vNormal);
  vec3 v = normalize(cameraPosition - vPos);
  vec3 h = reflect(-v, n);
  vec3 c = texture2D(map, vUv).rgb * shade(n, vPos)
    + studio(h, .1) * fresnel(dot(n, v), .03) * .7
    + glint(h, vPos, 70.) * .05;
  gl_FragColor = vec4(display(c), 1.);
}`,
    { map },
  )

const DISC = /* glsl */ `
/* Light split by the grooves, from the pointer's lamp and two fixed ones. */
vec3 grating(vec3 v, vec3 radial, vec3 groove, float tight) {
  return rainbow(normalize(uLamp - vPos) + v, radial, groove, tight) * 1.15
    + rainbow(vec3(-.36, .82, .44) + v, radial, groove, tight * 1.5) * .6
    + rainbow(vec3(.66, .32, .68) + v, radial, groove, tight * 1.7) * .5;
}`

/** Geometry radius is 1. Print on top, bare metal underneath, clear plastic round the hole. */
export const disc = (map: Print) =>
  make(
    /* glsl */ `
uniform sampler2D map;
${DISC}
void main() {
  float r = length(vLocal.xy);
  mat3 m = mat3(modelMatrix);
  vec3 radial = normalize(m * vec3(vLocal.xy / max(r, 1e-4), 0.));
  vec3 groove = cross(normalize(m[2]), radial);
  vec3 n = normalize(vNormal);
  vec3 v = normalize(cameraPosition - vPos);
  vec3 h = reflect(-v, n);
  float side = vLocalNormal.z;
  float aa = fwidth(r);
  vec3 g = grating(v, radial, groove, 34.);
  vec3 room = studio(h, .07);
  vec3 mirror = room * vec3(.88, .91, .95);
  vec3 c;
  if (side > .5) {
    vec3 ink = texture2D(map, vLocal.xy * .5 + .5).rgb;
    vec3 paint = ink * shade(n, vPos)
      + room * fresnel(dot(n, v), .035) * .8
      + glint(h, vPos, 55.) * .07
      + g * (.1 + .2 * ink);
    vec3 metal = mirror * .7 + g * .9;
    float printed = smoothstep(.352 - aa, .352 + aa, r) * (1. - smoothstep(.978 - aa, .978 + aa, r));
    c = mix(metal, paint, printed);
  } else if (side < -.5) {
    float data = smoothstep(.40 - aa, .40 + aa, r);
    c = mirror * mix(.8, .5, data) + g * mix(.15, 1.35, data);
  } else {
    c = room * .75;
  }
  vec4 color = vec4(display(c), 1.);
  float hub = 1. - smoothstep(.33 - aa, .33 + aa, r);
  if (abs(side) > .5 && hub > 0.) {
    float line = 0.;
    line += 1. - smoothstep(aa, .006 + aa, abs(r - .322));
    line += 1. - smoothstep(aa, .006 + aa, abs(r - .232));
    line += 1. - smoothstep(aa, .008 + aa, abs(r - .158));
    float f = fresnel(dot(n, v), .05);
    float a = .16 + line * .3 + f * .4;
    vec3 plastic = room * (f + .035) + shade(n, vPos) * line * .2 + glint(h, vPos, 300.) * .4 + g * .05;
    color = mix(color, vec4(veil(plastic, wall(), a), a), hub);
  }
  gl_FragColor = color;
}`,
    { map },
    clear,
  )

/** Standing letters: enamel in the room's ink. */
export const enamel = (ink: THREE.Color) =>
  make(
    /* glsl */ `
uniform vec3 uInk;
uniform float uFade;
void main() {
  vec3 n = normalize(vNormal);
  vec3 v = normalize(cameraPosition - vPos);
  vec3 h = reflect(-v, n);
  float front = smoothstep(.6, .95, vLocalNormal.z);
  vec3 body = mix(mix(uInk * .55, uRoom * .5, .28), uInk, front);
  vec3 c = body * shade(n, vPos) + studio(h, .16) * fresnel(dot(n, v), .035) * .8 + glint(h, vPos, 40.) * .05;
  gl_FragColor = vec4(display(c) * uFade, uFade);
}`,
    { uInk: { value: ink }, uFade: { value: 1 } },
    clear,
  )

/** ID pass: a printed card in a plastic sleeve, with a foil seal made the way the discs are. */
export const pass = (front: Print, back: Print, size: [number, number], strap: THREE.Color) =>
  make(
    /* glsl */ `
uniform sampler2D uFront, uBack;
uniform vec2 uSize;
uniform vec3 uStrap;
uniform float uHaze;
${DISC}
float box(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r;
}
void main() {
  vec3 n = normalize(vNormal);
  vec3 v = normalize(cameraPosition - vPos);
  vec3 h = reflect(-v, n);
  float face = vLocalNormal.z;
  float f = fresnel(dot(n, v), .045);
  vec3 room = studio(h, .08);
  vec3 matte = shade(n, vPos);
  vec3 sleeve = vec3(.02, .022, .028) * matte + room * (f + .05);
  vec3 c = sleeve;
  if (abs(face) > .8) {
    vec2 q = vLocal.xy / uSize;
    vec2 at = vec2(face > 0. ? q.x : -q.x, q.y) + .5;
    vec2 card = (at - .5) / vec2(.925, .945) + .5;
    float d = box(vLocal.xy, uSize * vec2(.4625, .4725), .045);
    float aa = fwidth(d);
    float inside = 1. - smoothstep(-aa, aa, d);
    vec3 paper = face > 0. ? texture2D(uFront, card).rgb : texture2D(uBack, card).rgb;
    vec3 lit = paper * matte * 1.04;
    // Foil seal over the corner of the photo.
    if (face > 0.) {
      vec2 s = (vLocal.xy - uSize * vec2(.315, .0)) / .17;
      float r = length(s);
      float ring = fwidth(r);
      float seal = (1. - smoothstep(1. - ring, 1. + ring, r)) * smoothstep(.2 - ring, .2 + ring, r);
      mat3 m = mat3(modelMatrix);
      vec3 radial = normalize(m * vec3(s / max(r, .001), 0.));
      vec3 foil = room * .42 + grating(v, radial, cross(n, radial), 9.) * .8 + .03;
      foil *= .82 + .18 * step(.5, fract(r * 9.));
      lit = mix(lit, foil, seal * .92);
    }
    c = mix(sleeve, lit + room * f * .9 + glint(h, vPos, 240.) * .25 + glint(h, vPos, 26.) * .035, inside);
    c += (1. - smoothstep(0., aa * 2., abs(d))) * .12 * matte;
  }
  gl_FragColor = vec4(mix(display(c), display(uRoom), uHaze), 1.);
}`,
    {
      uFront: front,
      uBack: back,
      uSize: { value: new THREE.Vector2(...size) },
      uStrap: { value: strap },
      uHaze: { value: 0 },
    },
  )

/** `fade` holds two heights on screen: where the strap has gone, and where it is whole. */
export const ribbon = (map: Print, fade: THREE.IUniform<THREE.Vector2>) =>
  make(
    /* glsl */ `
uniform sampler2D map;
uniform float uHaze;
uniform vec2 uFade;
void main() {
  float a = 1. - smoothstep(uFade.y, uFade.x, vPos.y * ${DISTANCE.toFixed(1)} / (${DISTANCE.toFixed(1)} - vPos.z));
  if (a < .004) discard;
  vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1. : -1.);
  vec3 v = normalize(cameraPosition - vPos);
  vec3 h = reflect(-v, n);
  vec3 c = texture2D(map, vUv).rgb * shade(n, vPos) + studio(h, .5) * fresnel(dot(n, v), .03) * .4;
  gl_FragColor = vec4(mix(display(c), display(uRoom), uHaze) * a, a);
}`,
    { map, uHaze: { value: 0 }, uFade: fade },
    { ...clear, side: THREE.DoubleSide },
  )

export const steel = () =>
  make(
    /* glsl */ `
uniform float uHaze;
void main() {
  vec3 n = normalize(vNormal);
  vec3 v = normalize(cameraPosition - vPos);
  vec3 h = reflect(-v, n);
  vec3 c = studio(h, .16) * vec3(.74, .77, .82) + glint(h, vPos, 50.) * .6;
  gl_FragColor = vec4(mix(display(c), display(uRoom), uHaze), 1.);
}`,
    { uHaze: { value: 0 } },
  )

/** The skill disc, drawn on a square so its edges stay perfect at any size. */
export const record = (text: Print) =>
  make(
    /* glsl */ `
uniform sampler2D uText;
uniform float uTurn[6];
uniform float uLit[6];
uniform float uWords, uFade, uBeyond, uPulse, uGlow;
${DISC}
void main() {
  float r = length(vLocal.xy);
  float aa = fwidth(r) * .75;
  float body = (1. - smoothstep(1. - aa, 1. + aa, r)) * smoothstep(.15 - aa, .15 + aa, r);
  float hole = (1. - smoothstep(.15 - aa, .15 + aa, r)) * uBeyond;
  if (body + hole < .002) discard;
  mat3 m = mat3(modelMatrix);
  vec3 radial = normalize(m * vec3(vLocal.xy / max(r, 1e-4), 0.));
  vec3 n = normalize(vNormal);
  vec3 groove = cross(n, radial);
  vec3 v = normalize(cameraPosition - vPos);
  vec3 h = reflect(-v, n);
  vec3 g = grating(v, radial, groove, 26.);
  float data = smoothstep(.36 - aa, .36 + aa, r);
  vec3 room = studio(h, .08);

  // Which ring, and where along its line of text.
  float k = (${RING.outer.toFixed(3)} - r) / ${RING.width.toFixed(4)};
  int i = int(floor(clamp(k, 0., 5.999)));
  float inRing = step(0., k) * step(k, 6.);
  float turn = 0., lit = 0.;
  for (int j = 0; j < 6; j++) if (j == i) { turn = uTurn[j]; lit = uLit[j]; }
  float u = -atan(vLocal.y, vLocal.x) / 6.2831853 + turn;
  float lod = log2(max(aa * 1.33 * 128. / ${RING.width.toFixed(4)}, 1.));
  float word = textureLod(uText, vec2(u, 1. - (float(i) + fract(k)) / 6.), lod).r * inRing * uWords;
  float gap = 1. - smoothstep(aa, .0035 + aa, abs(fract(k + .5) - .5) * ${RING.width.toFixed(4)});

  float wave = exp(-pow((r - uPulse) * 13., 2.));
  vec3 c = vec3(.0085, .009, .011) * shade(n, vPos)
    + room * (fresnel(dot(n, v), .05) + .035)
    + g * mix(.04, .15 + lit * .25 + uGlow * .5 + uBeyond * .3, data)
    + glint(h, vPos, 90.) * .12;
  c *= 1. - gap * inRing * .55;
  c = mix(c, vec3(mix(.46, 1., lit)), word * mix(.86, 1., lit));
  c += (g * 1.6 + .16) * wave * data;
  // Going through the hole, its rim lights up like an eclipse.
  float rim = clamp((r - .15) / .085, 0., 1.);
  float line = .5 + .5 * sin(r * 1100.);
  line = mix(1., line, .3 * (1. - smoothstep(.0004, .0016, aa)));
  vec3 hub = (room * .1 + .01) * line;
  hub += textureLod(uSpectrum, vec2(mix(410., 660., rim) / 3400., .5), 0.).rgb * exp(-rim * 2.6) * uBeyond * 1.5 * line;
  c = mix(c, hub, 1. - smoothstep(.235 - aa, .235 + aa, r));
  float a = body * uFade;
  vec3 night = vec3(.0312, .0353, .0431);
  gl_FragColor = vec4(display(c) * a + night * hole, a + hole);
}`,
    {
      uText: text,
      uTurn: { value: [0, 0, 0, 0, 0, 0] },
      uLit: { value: [0, 0, 0, 0, 0, 0] },
      uWords: { value: 1 },
      uFade: { value: 1 },
      uBeyond: { value: 0 },
      uPulse: { value: -1 },
      uGlow: { value: 0 },
    },
    { ...clear, depthWrite: false },
  )
