import * as THREE from "three"
import { EDGE, FILL, PITCH } from "../lettering"
import type { Room } from "../rooms"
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
export const make = (fragmentShader: string, uniforms: Uniforms = {}, options: THREE.ShaderMaterialParameters = {}) =>
  new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: HEAD + fragmentShader.replace("void main() {", "void main() {\n  look();"),
    uniforms: { ...light, ...uniforms },
    ...options,
  })
/** A room's ink with the lights on, and with them off. */
export const inks = ({ light, dark }: Room) => ({ value: [new THREE.Color(light.ink), new THREE.Color(dark.ink)] })
/** Colour already multiplied by its opacity, so highlights stay bright on clear plastic. */
export const clear: THREE.ShaderMaterialParameters = { transparent: true, premultipliedAlpha: true }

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

export const DISC = /* glsl */ `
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
  vec3 seen = studio(h, .07);
  vec3 mirror = seen * vec3(.88, .91, .95);
  vec3 c;
  if (side > .5) {
    vec3 ink = texture2D(map, vLocal.xy * .5 + .5).rgb;
    vec3 paint = ink * shade(n, vPos)
      + seen * fresnel(dot(n, v), .035) * .8
      + glint(h, vPos, 55.) * .07
      + g * (.1 + .2 * ink);
    vec3 metal = mirror * .7 + g * .9;
    float printed = smoothstep(.352 - aa, .352 + aa, r) * (1. - smoothstep(.978 - aa, .978 + aa, r));
    c = mix(metal, paint, printed);
  } else if (side < -.5) {
    float data = smoothstep(.40 - aa, .40 + aa, r);
    c = mirror * mix(.8, .5, data) + g * mix(.15, 1.35, data);
  } else {
    c = seen * .75;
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
    vec3 plastic = seen * (f + .035) + shade(n, vPos) * line * .2 + glint(h, vPos, 300.) * .4 + g * .05;
    color = mix(color, vec4(veil(plastic, wall(), a), a), hub);
  }
  gl_FragColor = color;
}`,
    { map },
    clear,
  )

/** Standing letters: enamel in the room's ink. */
export const enamel = (room: Room) =>
  make(
    /* glsl */ `
uniform vec3 uInks[2];
uniform float uFade;
void main() {
  vec3 ink = mix(uInks[0], uInks[1], dusk);
  vec3 n = normalize(vNormal);
  vec3 v = normalize(cameraPosition - vPos);
  vec3 h = reflect(-v, n);
  float front = smoothstep(.6, .95, vLocalNormal.z);
  vec3 body = mix(mix(ink * .55, room * .5, .28), ink, front);
  vec3 c = body * shade(n, vPos) + studio(h, .16) * fresnel(dot(n, v), .035) * .8 + glint(h, vPos, 40.) * .05;
  gl_FragColor = vec4(display(c) * uFade, uFade);
}`,
    { uInks: inks(room), uFade: { value: 1 } },
    clear,
  )

/** Which bit of the name this is, and how early that bit goes when it crumbles. The pieces it turns into know it too. */
export const CRUMB = /* glsl */ `
float crumb(vec2 p) { return (fract(sin(dot(floor(p * 17.), vec2(12.9898, 78.233))) * 43758.5453) - .5) * 1.5; }`

/** How much of the room's colour shows in the grooves before light has run along them. work.css has it too. */
const UNCUT = 0.2
/**
 * Veer's name: black letters with bright grooves running along every stroke, which split light the
 * way a disc's do. They start out as flat as the page draws them, and dark until light reaches them.
 */
export const grooved = (room: Room) =>
  make(
    /* glsl */ `
uniform vec3 uInks[2];
uniform vec2 uRun;
uniform float uSolid, uCrumbled;
varying vec3 vGroove;
varying vec4 vTrack;
${DISC}
${CRUMB}
/* A light makes a bright patch on turned metal wherever the grooves run square to it. */
float patchOf(vec3 s, vec3 groove, float tight) {
  float along = dot(normalize(s), groove);
  return exp(-along * along * tight);
}
vec3 polished(vec3 v, vec3 n) {
  vec3 h = reflect(-v, normalize(n));
  return studio(h, .1) * vec3(.62, .64, .665) + glint(h, vPos, 40.) * .16;
}
void main() {
  if (vPos.x + crumb(vPos.xy) < uCrumbled) discard;
  vec3 n = normalize(vNormal);
  vec3 v = normalize(cameraPosition - vPos);
  vec3 groove = normalize(vGroove);
  vec3 left = normalize(cross(mat3(modelMatrix)[2], groove));
  vec3 h = reflect(-v, n);
  float front = step(.9, abs(vLocalNormal.z));

  // Distance from the middle line of the nearest groove, with round ends.
  float k = fract(vTrack.x) - .5;
  const float thick = ${((PITCH * FILL) / 2).toFixed(5)};
  vec2 b = vec2(abs(k) * ${PITCH.toFixed(5)}, thick + ${EDGE.toFixed(5)} - min(vTrack.y, vTrack.z));
  float d = (b.y > 0. ? length(b) : b.x) - thick;
  float aa = max(length(vec2(dFdx(vTrack.x), dFdy(vTrack.x))) * ${PITCH.toFixed(5)}, 1e-5);
  float line = clamp(.5 - d / aa, 0., 1.) * step(0., vTrack.x);

  vec3 ink = mix(uInks[0], uInks[1], dusk);
  vec3 body = ink * .3 * shade(n, vPos) + studio(h, .14) * fresnel(dot(n, v), .035) * .8 + glint(h, vPos, 50.) * .06;
  body *= mix(1., .55, front);

  // A groove has two sloping sides. A pixel can be wider than either, so it takes its share of both.
  vec3 sides = mix(polished(v, n - left * .6), polished(v, n + left * .6), clamp(.5 + k * ${PITCH.toFixed(5)} / aa, 0., 1.));
  float turned = patchOf(normalize(uLamp - vPos) + v, groove, 7.) * .52
    + patchOf(vec3(-.36, .82, .44) + v, groove, 9.) * .38
    + patchOf(vec3(.66, .32, .68) + v, groove, 12.) * .25;
  // They get closer together along the way, as they do in holographic foil, so the colours run along too.
  vec3 metal = sides * (.08 + turned) + grating(v + left * vTrack.w * .09, left, groove, 15.) * 3.2;

  // The light that runs along the grooves, white at the front with its colours strung out behind.
  float since = mix(uRun.x, uRun.y, dusk) - vTrack.w - max(vTrack.x, 0.) * .05;
  float lit = smoothstep(0., .05, since);
  vec3 trail = textureLod(uSpectrum, vec2(mix(650., 420., clamp(since / .9, 0., 1.)) / 3400., .5), 0.).rgb;
  metal += (exp(-since * 9.) * 1.3 + trail * exp(-since * 2.4) * 1.5) * lit;

  vec3 drawn = mix(display(ink), display(room), line * ${UNCUT.toFixed(2)});
  vec3 dark = mix(drawn, display(body), uSolid * (1. - line));
  gl_FragColor = vec4(mix(dark, display(mix(body, metal, line)), lit), 1.);
}`,
    { uInks: inks(room), uRun: { value: new THREE.Vector2() }, uSolid: { value: 0 }, uCrumbled: { value: -1e3 } },
    {
      vertexShader: VERTEX.replace(
        "void main() {",
        /* glsl */ `
attribute vec2 aAlong;
attribute vec4 aTrack;
varying vec3 vGroove;
varying vec4 vTrack;
void main() {
  vGroove = mat3(modelMatrix) * vec3(aAlong, 0.);
  vTrack = aTrack;`,
      ),
    },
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
  vec3 seen = studio(h, .08);
  vec3 matte = shade(n, vPos);
  // A dark sleeve would be lost against a dark wall, so it catches more of the light there.
  vec3 sleeve = (vec3(.02, .022, .028) * matte + seen * (f + .05)) * (1. + 1.4 * dusk);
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
      vec3 foil = seen * .42 + grating(v, radial, cross(n, radial), 9.) * .8 + .03;
      foil *= .82 + .18 * step(.5, fract(r * 9.));
      lit = mix(lit, foil, seal * .92);
    }
    c = mix(sleeve, lit + seen * f * .9 + glint(h, vPos, 240.) * .25 + glint(h, vPos, 26.) * .035, inside);
    c += (1. - smoothstep(0., aa * 2., abs(d))) * .12 * matte;
  }
  gl_FragColor = vec4(mix(display(c), display(room), uHaze), 1.);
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
  gl_FragColor = vec4(mix(display(c), display(room), uHaze) * a, a);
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
  gl_FragColor = vec4(mix(display(c), display(room), uHaze), 1.);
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
uniform float uWords, uFade, uBeyond, uPulse, uBeam;
${DISC}
void main() {
  float r = length(vLocal.xy);
  float aa = fwidth(r) * .75;
  float body = (1. - smoothstep(1. - aa, 1. + aa, r)) * smoothstep(.15 - aa, .15 + aa, r);
  if (body < .002) discard;
  mat3 m = mat3(modelMatrix);
  vec3 radial = normalize(m * vec3(vLocal.xy / max(r, 1e-4), 0.));
  vec3 n = normalize(vNormal);
  vec3 groove = cross(n, radial);
  vec3 v = normalize(cameraPosition - vPos);
  vec3 h = reflect(-v, n);
  // In the beam the colours run right round it.
  vec3 g = grating(v, radial, groove, mix(26., 7., uBeam));
  float data = smoothstep(.36 - aa, .36 + aa, r);
  vec3 seen = studio(h, .08);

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
    + seen * (fresnel(dot(n, v), .05) + .035)
    + g * mix(.04, .15 + lit * .25 * (1. - uBeam) + uBeam * .62 + uBeyond * .3, data)
    + glint(h, vPos, 90.) * .12;
  c *= 1. - gap * inRing * .55;
  c = mix(c, vec3(mix(.46, 1., lit * (1. - uBeam * .5))), word * mix(.86, 1., lit));
  c += (g * 1.6 + .16) * wave * data;
  c += vec3(.5, .52, .6) * (.12 + g) * exp(-pow((r - .988) * 110., 2.)) * uBeam;
  // Going through the hole, its rim lights up like an eclipse.
  float rim = clamp((r - .15) / .085, 0., 1.);
  float line = .5 + .5 * sin(r * 1100.);
  line = mix(1., line, .3 * (1. - smoothstep(.0004, .0016, aa)));
  vec3 hub = (seen * .1 + .01) * line;
  hub += textureLod(uSpectrum, vec2(mix(410., 660., rim) / 3400., .5), 0.).rgb * exp(-rim * 2.6) * uBeyond * 1.5 * line;
  c = mix(c, hub, 1. - smoothstep(.235 - aa, .235 + aa, r));
  float a = body * uFade;
  gl_FragColor = vec4(display(c) * a, a);
}`,
    {
      uText: text,
      uTurn: { value: [0, 0, 0, 0, 0, 0] },
      uLit: { value: [0, 0, 0, 0, 0, 0] },
      uWords: { value: 1 },
      uFade: { value: 1 },
      uBeyond: { value: 0 },
      uPulse: { value: -1 },
      uBeam: { value: 0 },
    },
    { ...clear, depthWrite: false },
  )
