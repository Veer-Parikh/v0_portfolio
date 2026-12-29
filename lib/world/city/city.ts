import * as THREE from "three"
import { roles } from "../../content"
import { EXCHANGE, isLit, places } from "../../places"
import { View } from "../kit"
import { light, LIGHT } from "../light"
import { DISC } from "../materials"
import { clamp, damp, easeInOut, mix, smooth, wrap } from "../math"
import type { Area } from "./names"
import { angleOf, build, CENTRE, EDGE, HOLE, KIND, PEAK, PLACES, RING, ROADS, SIGN, TOPS } from "./plan"

/*
 * The night city on its disc, a black mirror. It is one model drawn twice, the second time upside down for
 * the mirror. Windows, street lamps and cars are not things in it: they are worked out for each pixel.
 */

/** Where the city stands in the window once it can be seen from the side: its middle and half its width, in CSS pixels, and how far it leans to the reader. */
type Stand = { x: number; y: number; r: number; tilt: number }
export type CityScore = {
  /** The page it belongs to is open. */
  on: boolean
  /** How far the reader is through the hole of the skill disc, and how far the city has come up from a map to a skyline. */
  through: number
  hole: { x: number; y: number; r: number }
  tip: number
  /** The places that have been visited, one bit each, and the one that is pointed at, which can be the one in the middle. */
  lit: number
  place: number | null
}
/** Where a place's name goes, in CSS pixels, how near the front it is from -1 to 1, and how much of it to show. */
export type Mark = { x: number; y: number; front: number; show: number }

const list = (values: readonly number[]) => values.map((v) => v.toFixed(4)).join(", ")
const spots = Array.from({ length: PLACES }, (_, i) => `vec2(${(Math.sin(angleOf(i)) * RING).toFixed(3)}, ${(Math.cos(angleOf(i)) * RING).toFixed(3)})`).join(", ")

/** The places, and the one in the middle. */
const ALL = PLACES + 1

const TOOLS = /* glsl */ `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
/* How much of a pixel this wide lies between two edges. */
float cover(float x, float lo, float hi, float wide) { return clamp((min(x + wide * .5, hi) - max(x - wide * .5, lo)) / wide, 0., 1.); }
const vec3 WARM = vec3(1., .66, .3), PALE = vec3(1., .86, .64), COOL = vec3(.62, .8, 1.);
`

const CITY_VERTEX = /* glsl */ `
attribute vec4 aWall, aInfo;
attribute vec3 aTint;
uniform float uLit[${ALL}], uRise, uFlip;
uniform vec2 uShift;
uniform vec3 uGlow[${ALL}];
varying vec3 vP, vN, vTint;
varying vec2 vAt;
varying float vHigh;
flat varying vec2 vSize;
flat varying vec3 vGlow;
/* What is on it, a number of its own, how much of it is lit. */
flat varying vec3 vIs;
void main() {
  vec3 p = position;
  int i = int(aInfo.y + .5);
  vIs = vec3(aInfo.x, aInfo.z, uLit[i]);
  vGlow = uGlow[i];
  // It comes up out of the mirror from the middle outwards.
  float up = clamp(uRise * 1.75 - length(p.xz) * .075, 0., 1.);
  up = 1. - pow(1. - up, 3.);
  p.y -= (1. - up) * (aInfo.w + .1);
  vHigh = p.y;
  p.y *= uFlip;
  vP = p;
  vN = normal * vec3(1., uFlip, 1.);
  vTint = aTint;
  vAt = aWall.xy;
  vSize = aWall.zw;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
  gl_Position.xy += uShift * gl_Position.w;
}`

const CITY = /* glsl */ `
${LIGHT}
${TOOLS}
uniform float uFlip, uShow, uPulse;
uniform vec3 uEye, uMoon, uStraps[6];
uniform vec2 uClock;
varying vec3 vP, vN, vTint;
varying vec2 vAt;
varying float vHigh;
flat varying vec2 vSize;
flat varying vec3 vGlow;
flat varying vec3 vIs;

float hand(vec2 q, float a, float far, float thick) {
  vec2 to = vec2(sin(a), cos(a));
  float along = dot(q, to);
  return step(-.12, along) * step(along, far) * (1. - smoothstep(thick * .6, thick, abs(dot(q, vec2(to.y, -to.x)))));
}
/*
 * The logo of MCX, as drawn: 410 wide and 105 high, from 44 at the left and 0 at the top. How much of a pixel
 * this wide is in the blue of the M and the X, and in the red of the C.
 */
vec2 logo(vec2 p, float wide) {
  float y = p.y - 3., band = abs(p.y - 52.5) - 49.5;
  float a = abs(p.x - 118.5);
  float m = max(max(band, a - 74.5), max((17.5 - .2966 * y - a) * .9587, min(38.5 - a, (a - 45.5 + .3 * p.y) * .9578)));
  float b = abs(p.x - 388.7);
  float x = max(band, p.y < 50.7
    ? max((b - 60.3 + .798 * y) * .7817, (13.5 - .66 * y - b) * .8346)
    : max((b - 23.4 - .844 * (p.y - 50.7)) * .7642, (.69 * (p.y - 76.) - b) * .8231));
  vec2 q = pow(abs(p - vec2(268., 52.5)) / vec2(67., 52.5), vec2(2.45));
  float c = (pow(q.x + q.y, 1. / 2.45) - 1.) * 57.;
  c = max(c, (1. - length((p - vec2(267.5, 52.)) / vec2(25.5, 27.))) * 26.);
  c = max(c, min(p.x - 268., 8.75 - abs(p.y - 53.75)));
  return clamp(.5 - vec2(min(m, x), c) / wide, 0., 1.);
}
const vec3 LOGO_BLUE = vec3(0., .0382, .1981), LOGO_RED = vec3(.847, .0116, .0176);
/* Windows come on one after another as a place is lit. A few are on whatever happens. */
vec3 windows(vec2 at, vec2 size, vec2 px, float seed, float lit) {
  vec2 n = max(floor((size - .04) / vec2(.15, .19)), 1.);
  vec2 q = at / size * n, id = floor(q), f = fract(q), w = px / size * n;
  float chance = mix(.05, .74, lit);
  float on = step(hash(id + seed * 91.7), chance);
  vec3 c = mix(mix(WARM, PALE, hash(id * 1.7 + seed)), COOL, step(.86, hash(id.yx + seed * 37.)));
  c *= (.35 + 1.15 * hash(id + seed * 13.)) * on + .022 * (1. - on);
  c *= cover(f.x, .2, .8, w.x) * cover(f.y, .2, .82, w.y);
  // Too far away to tell one from the next.
  return mix(c, mix(WARM, PALE, .5) * chance * .34, smoothstep(.5, 1.2, max(w.x, w.y)));
}
void main() {
  if (vHigh < 0.) discard;
  float dim = 1.;
  if (uFlip < 0.) {
    // Only what the mirror shows between its hole and its edge.
    vec2 hit = mix(uEye.xz, vP.xz, uEye.y / (uEye.y - vP.y));
    float r = length(hit);
    if (r > ${(EDGE - 0.04).toFixed(2)} || r < ${HOLE.toFixed(2)}) discard;
    dim = .62 * exp(-vHigh * .22);
  }
  float seed = vIs.y;
  // A wave of light that runs outwards brings some of the windows on as it passes.
  float lit = min(vIs.z + .5 * exp(-pow((length(vP.xz) - uPulse) * .8, 2.)), 1.);
  vec2 at = vAt, size = vSize, px = max(fwidth(at), 1e-5);
  int kind = int(vIs.x + .5);
  vec3 n = normalize(vN);
  if (dot(n, uEye - vP) < 0.) n = -n;

  // The moon, and what the streets give back.
  float moon = max(dot(n, uMoon), 0.);
  float street = exp(-vHigh * 1.7);
  vec3 c = vTint * (vec3(.011, .015, .027) + vec3(.085, .115, .19) * moon + vec3(1., .62, .3) * .035 * street + vGlow * lit * .2 * street);
  vec3 glow = vec3(0.);

  if (kind == ${KIND.windows}) glow = windows(at, size, px, seed, lit);
  else if (kind == ${KIND.code}) {
    float rows = floor(size.y / .155);
    float y = (size.y - at.y) / size.y * rows + uTime * .3, row = floor(y);
    float x = at.x - .1, wide = size.x - .2, from = floor(hash(vec2(row, seed)) * 3.) * .09;
    float on = step(.1, hash(vec2(row, 5. + seed))) * step(hash(vec2(row, 9.)), mix(.12, 1., lit));
    float tall = cover(fract(y), .28, .74, px.y / size.y * rows);
    for (float k = 0.; k < 4.; k++) {
      float h = hash(vec2(row, k * 3.1 + seed)), end = min(from + .09 + .3 * h, wide), tone = hash(vec2(k, row + seed));
      vec3 ink = tone < .3 ? vec3(.24, .56, 1.) : tone < .52 ? vec3(1., .3, .48) : tone < .72 ? vec3(.36, .86, .4) : tone < .88 ? vec3(1., .66, .24) : vec3(.8, .84, 1.);
      if (end > from) glow += ink * cover(x, from, end, px.x) * tall * on * mix(.3, 1.35, lit);
      from = end + .05;
    }
  } else if (kind == ${KIND.barcode}) {
    // Light behind the bars, and the red line of a scanner going over them.
    float u = (at.x - .28) / (size.x - .56), board = cover(at.x, .28, size.x - .28, px.x) * cover(at.y, .42, 1.02, px.y);
    float w = px.x / (size.x - .56) * 58., q = u * 58.;
    float bar = 0.;
    for (float k = -1.; k < 2.; k++) bar += step(.47, hash(vec2(floor(q) + k, 3.))) * cover(q, floor(q) + k, floor(q) + k + 1., max(w, .02));
    glow = mix(vec3(1., .86, .66), vGlow, .35) * board * mix(1. - bar, .47, smoothstep(.8, 1.8, w)) * mix(.045, 1.15, lit);
    glow += vec3(1., .06, .03) * board * exp(-pow((u - .5 - .5 * sin(uTime * .7)) * 60., 2.)) * lit * 2.;
  } else if (kind == ${KIND.floors}) {
    float y = at.y / size.y * 6., level = floor(min(y, 5.99)), f = fract(y);
    float panes = floor(size.x / .19), q = at.x / size.x * panes;
    float on = step(hash(vec2(floor(q) + seed * 9., level + 3.)), mix(.06, .92, lit));
    vec3 strap = uStraps[5 - int(level)];
    glow = mix(PALE * .5, strap * 2.6, .74) * (on * (.6 + .6 * hash(vec2(level, floor(q)))) + .02) * cover(f, .2, .86, px.y / size.y * 6.);
    glow *= cover(fract(q), .07, .93, px.x / size.x * panes);
  } else if (kind == ${KIND.clock}) {
    vec2 q = (at / size - .5) * 2.;
    float r = length(q), aa = px.x / size.x * 2., a = atan(q.x, q.y) / 6.2831853 * 12.;
    float face = 1. - smoothstep(.94 - aa, .94 + aa, r);
    float marks = step(.74, r) * (1. - smoothstep(.06, .06 + aa * 2., abs(fract(a + .5) - .5)));
    float hands = max(hand(q, uClock.x, .5, .1 + aa), hand(q, uClock.y, .76, .07 + aa));
    glow = mix(PALE, vGlow, .25) * face * (1. - max(marks * .7, hands * .95)) * mix(.05, 1.25, lit);
  } else if (kind == ${KIND.land}) {
    // Lines of equal height, and the satellite's scan going over them.
    float k = vHigh / .15, line = 1. - smoothstep(.3, 1.3, abs(fract(k - .5) - .5) / max(fwidth(k), 1e-4));
    line *= smoothstep(.05, .12, vHigh);
    float scan = at.x - mod(uTime * .45, 5.) + .7;
    glow = vGlow * line * mix(.05, .5, lit) + vGlow * lit * (exp(-scan * scan * 260.) * .7 + exp(-abs(scan) * 3.) * step(scan, 0.) * .12);
    glow += vec3(.05, .3, .85) * lit * (1. - smoothstep(.02, .16, vHigh)) * .35 * smoothstep(.0, .3, min(min(at.x, size.x - at.x), min(at.y, size.y - at.y)));
  } else if (kind == ${KIND.river}) {
    float wave = sin(at.y * 7. + uTime * 1.3 + sin(at.x * 11. + at.y * 3.) * 1.4);
    glow = vec3(.05, .36, 1.) * mix(.09, .85, lit) * (.7 + .3 * wave) + vec3(.6, .85, 1.) * pow(.5 + .5 * wave, 14.) * mix(.06, .5, lit);
  } else if (kind == ${KIND.page}) {
    float y = at.y / .17, x = at.x;
    float line = cover(fract(y), .36, .64, px.y / .17) * cover(x, .2, 1.2 + .24 * hash(vec2(floor(y), seed)), px.x);
    glow = vec3(1., .84, .56) * (1. - line * .62) * mix(.028, .74, lit);
    c *= 1.6;
  } else if (kind == ${KIND.lock}) {
    vec2 q = at - size * vec2(.5, .53);
    float hole = 1. - smoothstep(.15 - px.x, .15 + px.x, length(q - vec2(0., .1)));
    float w = .055 + max(-q.y, 0.) * .22;
    hole = max(hole, cover(q.x, -w, w, px.x) * cover(q.y, -.34, .06, px.y));
    float r = length(q), a = atan(q.y, q.x);
    float ring = cover(r, .47, .51, px.x) * step(.3, fract(a / 6.2831853 * 5. + uTime * .05)) + cover(r, .56, .575, px.x);
    float seams = cover(at.y, .1, .125, px.y) + cover(at.y, size.y - .125, size.y - .1, px.y);
    glow = vGlow * (hole * mix(.06, 1.7, lit) + (ring + seams * .5) * mix(.05, .75, lit));
    c *= 1. - hole * .8;
  } else if (kind == ${KIND.glass}) {
    // Offices behind dark glass, seven floors of them over the lobby, between the pale bands.
    float u = at.x / size.x, w = px.x / size.x;
    float pale = size.x > 1.9 ? cover(u, 0., .03, w) + cover(u, .25, .42, w) + cover(u, .9, 1., w) : cover(u, 0., .1, w) + cover(u, .9, 1., w);
    float k = (at.y - .78) / .377, level = floor(k), f = fract(k), h = px.y / .377;
    float panes = floor(size.x / .115), pane = u * panes, id = floor(pane / 2.);
    float on = step(hash(vec2(id + seed * 71., level + 2.)), .8);
    vec3 room = mix(PALE, COOL, .1 + .6 * hash(vec2(level, id * 3.1))) * (.3 + .72 * hash(vec2(id, level * 1.3 + seed)) * (.5 + .7 * f)) * on;
    room *= cover(f, .2, .94, h) * mix(cover(fract(pane), .07, .93, w * panes), .86, smoothstep(.5, 1.2, w * panes));
    // Whoever is in is seen from the street through the lobby.
    vec3 lobby = vec3(1., .74, .42) * (.5 + .5 * smoothstep(0., .4, at.y)) * cover(fract(u * 9.), .04, .96, w * 9.);
    float up = step(.6, at.y);
    pale *= up;
    glow = mix(lobby, room, up) * (1. - pale) * lit;
    // The bands are lit from below, and the glass between them is nearly black.
    c = mix(c * .22, c * 1.25 + vTint * vec3(.95, .97, 1.) * (.05 + .3 * exp(-(at.y - .78) * .85)) * lit, pale);
    c += vTint * .1 * cover(f, .02, .13, h) * up * (1. - pale);
  } else if (kind == ${KIND.fascia} || kind == ${KIND.sign}) {
    bool top = kind == ${KIND.sign};
    // The one at the top is a box of light, the one over the lobby a band with lamps shining on it.
    float across = size.x * (top ? .86 : .46), by = 410. / across;
    vec2 ink = logo(vec2(249. + (at.x - size.x * .5) * by, 52.5 - (at.y - size.y * .5) * by), px.x * by);
    vec3 board = top ? vec3(.9, .93, .97) * (.86 + .14 * at.y / size.y) : vTint * (.2 + .34 * smoothstep(.0, 1., at.y / size.y));
    vec3 blue = top ? LOGO_BLUE : LOGO_BLUE * .9;
    c = mix(c, mix(mix(board, blue, ink.x), LOGO_RED, ink.y), lit);
    // In the mirror it is a gleam. Half a logo between two houses would look like a mistake.
    if (uFlip < 0.) c = vec3(.1, .13, .2) * lit;
  } else if (kind == ${KIND.plaza}) {
    float r = length(vP.xz);
    c *= .5;
    glow = vec3(1., .74, .44) * lit * (.16 * smoothstep(1.4, .9, r) + .9 * exp(-pow((r - 1.3) / max(.014, fwidth(r) * .6), 2.)) * .5);
  } else if (kind == ${KIND.lamp}) glow = mix(vTint, mix(vGlow, PALE, .4), .6) * mix(.12, 1.9, lit);

  // Every edge catches a little of the moon, like the lines of a drawing.
  if (kind < ${KIND.land} || kind == ${KIND.lock} || kind == ${KIND.glass} || kind == ${KIND.fascia}) {
    vec2 away = min(at, size - at);
    vec2 line = 1. - smoothstep(px * .4, px * 1.4, away);
    vec2 room = smoothstep(vec2(4.), vec2(14.), size / px);
    c += vec3(.3, .42, .72) * max(line.x * room.x, line.y * room.y) * (.07 + .3 * moon);
  }
  // Air: what is further back is a little paler.
  float back = (distance(uEye, vP) - length(uEye)) / ${EDGE.toFixed(1)};
  c = mix(c + glow, vec3(.016, .023, .044), .3 * smoothstep(-.3, 1., back) * exp(-vHigh * .25));
  gl_FragColor = vec4(display(c * dim) * uShow, uShow);
}`

const FLOOR_VERTEX = /* glsl */ `
uniform vec2 uShift;
varying vec3 vP, vPos, vNormal;
void main() {
  vP = position;
  vec4 w = modelMatrix * vec4(position, 1.);
  vPos = w.xyz;
  vNormal = normalize(mat3(modelMatrix) * vec3(0., 1., 0.));
  gl_Position = projectionMatrix * viewMatrix * w;
  gl_Position.xy += uShift * gl_Position.w;
}`
const FLOOR = /* glsl */ `
${LIGHT}
uniform mat4 modelMatrix;
uniform float uLit[${ALL}], uShow, uAll, uPulse;
uniform vec3 uGlow[${ALL}], uEye;
varying vec3 vP, vPos, vNormal;
${DISC}
${TOOLS}
const vec2 SPOTS[${PLACES}] = vec2[](${spots});
const float ROADS[3] = float[](${list(ROADS)});
void main() {
  vec2 p = vP.xz;
  float r = length(p), aa = fwidth(r), around = atan(p.x, p.y);
  float body = smoothstep(${HOLE.toFixed(2)} - aa, ${HOLE.toFixed(2)} + aa, r) * (1. - smoothstep(${EDGE.toFixed(2)} - aa, ${EDGE.toFixed(2)} + aa, r));
  if (body < .003) discard;
  vec3 out2 = vec3(p.x / r, 0., p.y / r);
  vec3 radial = normalize(mat3(modelMatrix) * out2), n = normalize(vNormal), v = normalize(cameraPosition - vPos);
  vec3 g = grating(v, radial, cross(n, radial), mix(16., 5., uAll));
  float ends = smoothstep(2.2, 2.6, r);

  // A dark mirror, with the light of every place that is lit lying on the ground round it.
  vec3 c = vec3(.004, .005, .008) + g * ends * .02;
  // With all of them lit it plays: its colours run round it in two bright fans, as on any disc held to the light.
  if (uAll > 0.) {
    float turn = fract((around - uTime * .16) / 3.14159265 + r * .012) - .5;
    vec3 split = textureLod(uSpectrum, vec2(mix(405., 680., clamp(turn * 2.1 + .5, 0., 1.)) / 3400., .5), 0.).rgb;
    c += split * ends * uAll * .26 * smoothstep(.34, .1, abs(turn)) * (.75 + .25 * sin(r * 26.));
  }
  float near = 0.;
  for (int i = 0; i < ${PLACES}; i++) {
    vec2 d = p - SPOTS[i];
    float a = uLit[i] * exp(-dot(d, d) * .34);
    c += uGlow[i] * a * .17 * (1. - uAll * .55);
    near += a;
  }
  c += uGlow[${CENTRE}] * uLit[${CENTRE}] * exp(-max(r - ${HOLE.toFixed(2)}, 0.) * 1.15) * .07;
  float mirror = .58;

  // The tracks are roads, with lamps along both sides and cars each way.
  for (int k = 0; k < 3; k++) {
    float at = ROADS[k], away = r - at;
    if (abs(away) > .75) continue;
    float road = 1. - smoothstep(.2 - aa, .2 + aa, abs(away));
    mirror = mix(mirror, .16, road * .8);
    c = mix(c, vec3(.011, .012, .017) + near * .02, road);
    c += vec3(.2, .24, .34) * (1. - smoothstep(aa * .4, aa * 1.4, abs(abs(away) - .2))) * .2;
    float posts = floor(6.2831853 * at / .92), s = around / 6.2831853 * posts, f = (fract(s) - .5) * 6.2831853 * at / posts;
    float d = length(vec2(f, abs(away) - .27)), spot = max(.026, aa * .62);
    c += vec3(1., .62, .28) * (exp(-d * d / (spot * spot)) * 1.5 * (.026 / spot) + exp(-d * d * 22.) * .085);
    for (float way = -1.; way < 2.; way += 2.) {
      float cars = floor(at * (way < 0. ? 3.1 : 2.7)), gap = 6.2831853 * at / cars;
      float q = around / 6.2831853 * cars - way * uTime * (.62 + .1 * float(k)) / gap * .55, id = mod(floor(q), cars);
      if (hash(vec2(id, way * 7. + float(k) * 3.)) < .42) continue;
      float along = (fract(q) - .5) * gap, over = away - way * .095, thin = max(.026, aa * .6);
      // White when it is coming, red when it is going.
      vec3 to = vec3(cos(around), 0., -sin(around)) * way;
      float coming = smoothstep(-.12, .12, dot(to, normalize(uEye - vP)));
      vec3 lamp = mix(vec3(1., .07, .035), vec3(1., .92, .78), coming);
      float tail = along * way < 0. ? 5. : 26.;
      c += lamp * exp(-over * over / (thin * thin)) * exp(-abs(along) * tail) * 1.5 * (.026 / thin);
      c += lamp * exp(-(over * over + along * along) * 34.) * .12;
    }
  }
  // Clear plastic round the hole, and bright edges.
  float hub = 1. - smoothstep(2.12 - aa, 2.12 + aa, r);
  c = mix(c, vec3(.012, .014, .02) + g * .05, hub * .8);
  mirror = mix(mirror, .3, hub);
  float edge = exp(-pow((r - ${(EDGE - 0.05).toFixed(2)}) / max(.045, aa * .7), 2.)), rim = exp(-pow((r - ${(HOLE + 0.05).toFixed(2)}) / max(.04, aa * .7), 2.)) + exp(-pow((r - 2.12) / max(.03, aa * .7), 2.)) * .5;
  c += (edge * .34 + rim * .2) * (vec3(.3, .4, .62) + g * mix(.8, 2.4, uAll));
  // Light run outwards through the grooves.
  c += (g * .9 + vec3(.12, .15, .22)) * exp(-pow((r - uPulse) * 1.3, 2.)) * ends;
  float a = (1. - mirror) * body * uShow;
  gl_FragColor = vec4(display(c) * body * uShow, a);
}`

/** Light in the air: over every place that is lit, and behind the whole city. */
const AIR_VERTEX = /* glsl */ `
attribute vec3 aAt;
attribute float aPlace;
uniform float uLit[${ALL}], uSize;
uniform vec2 uShift;
uniform vec3 uGlow[${ALL}];
varying vec2 vAt;
varying vec4 vLight;
void main() {
  vAt = position.xy;
  vec4 at = viewMatrix * modelMatrix * vec4(aAt, 1.);
  if (aPlace > ${CENTRE}.5) {
    vec3 all = vec3(0.);
    float sum = 0.;
    for (int i = 0; i < ${PLACES}; i++) { all += uGlow[i] * uLit[i]; sum += uLit[i]; }
    vLight = vec4(vec3(.022, .036, .078) + all / max(sum, 1.) * sum * .0055, 1.);
    at.xy += position.xy * uSize * vec2(15., 8.5);
  } else {
    int i = int(aPlace + .5);
    vLight = vec4(uGlow[i], 0.) * uLit[i] * .105;
    at.xy += position.xy * uSize * 3.1;
  }
  gl_Position = projectionMatrix * at;
  gl_Position.xy += uShift * gl_Position.w;
}`
const AIR = /* glsl */ `
${LIGHT}
uniform float uShow, uRise;
varying vec2 vAt;
varying vec4 vLight;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  float d = max(1. - length(vAt), 0.);
  vec3 c = display(vLight.rgb * d * d * uRise) * uShow;
  gl_FragColor = vec4(max(c + (hash(gl_FragCoord.xy) - .5) / 180. * step(.004, c.b), 0.), 0.);
}`

const quads = (at: readonly (readonly [number, number, number, number])[]) => {
  const g = new THREE.BufferGeometry()
  const corners = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(at.flatMap(() => corners)), 3))
  g.setAttribute("aAt", new THREE.BufferAttribute(new Float32Array(at.flatMap(([x, y, z]) => [x, y, z, x, y, z, x, y, z, x, y, z])), 3))
  g.setAttribute("aPlace", new THREE.BufferAttribute(new Float32Array(at.flatMap((q) => [q[3], q[3], q[3], q[3]])), 1))
  g.setIndex(at.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((k) => i * 4 + k)))
  return g
}

/** Where the city stands in a window of this size, clear of the words. */
export function standing({ w, stage: h, tall }: Pick<View, "w" | "stage" | "tall">): Stand {
  if (tall) return { x: w * 0.5, y: h * 0.645, r: Math.min(w * 0.6, h * 0.32), tilt: 0.5 }
  const r = Math.min(w * 0.31, h * 0.58)
  // In a low, wide window it keeps to the right, so that no tower comes up behind the mail address.
  return { x: Math.max(w * 0.665, w * 0.98 - r * 1.07), y: h * 0.64, r, tilt: 0.36 }
}

const FAR = 5
/** A turn round in about two minutes. */
const SPEED = 0.052
const at = new THREE.Vector3()
const here = new THREE.Vector3()
const q = new THREE.Quaternion()
const foot = { x: 0, y: 0 }
/** Which way a place faces. The one in the middle looks out between the first two. */
const turnOf = (i: number) => (i === CENTRE ? Math.PI / PLACES : angleOf(i))
const spot = (i: number, y: number) => (i === CENTRE ? here.set(0, y, 0) : here.set(Math.sin(angleOf(i)) * RING, y, Math.cos(angleOf(i)) * RING))

export class City {
  readonly group = new THREE.Group()
  /** The places, and the one in the middle after them. */
  readonly marks: Mark[] = Array.from({ length: ALL }, () => ({ x: 0, y: 0, front: 0, show: 0 }))
  /** The logo at the top of the one in the middle, which no name may cover. */
  readonly sign: Area = { left: 0, top: 0, right: 0, bottom: 0 }
  /** The visitor has hold of it. */
  held = false
  private u = {
    uLit: { value: Array.from({ length: ALL }, () => 0) },
    uGlow: { value: [...places, EXCHANGE].map((p) => new THREE.Color(p.glow)) },
    uStraps: { value: roles.map((r) => new THREE.Color(r.strap)) },
    uClock: { value: new THREE.Vector2() },
    uEye: { value: new THREE.Vector3() },
    uMoon: { value: new THREE.Vector3() },
    uRise: { value: 0 },
    uShow: { value: 0 },
    uAll: { value: 0 },
    uPulse: { value: 40 },
    uSize: { value: 1 },
    /** It is drawn as seen from right in front of it, and then moved to its place, so that it does not lean. */
    uShift: { value: new THREE.Vector2() },
  }
  private stand: Stand = { x: 0, y: 0, r: 1, tilt: 0.3 }
  private spin = -0.35
  private speed = SPEED
  /** The place that is to come to the front. */
  private facing: number | null = null
  private there = 0
  /** Pixels for each step of the plan, where the middle of it stands. */
  private step = 1

  constructor() {
    const m = build()
    const g = new THREE.BufferGeometry()
    for (const [name, data, size] of [["position", m.position, 3], ["normal", m.normal, 3], ["aWall", m.wall, 4], ["aTint", m.tint, 3], ["aInfo", m.info, 4]] as const) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(data), size))
    g.setIndex(m.index)
    const uniforms = { ...light, ...this.u }
    const add = (g: THREE.BufferGeometry, order: number, vertexShader: string, fragmentShader: string, options: THREE.ShaderMaterialParameters = {}, more = {}) => {
      const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...uniforms, ...more }, vertexShader, fragmentShader, transparent: true, premultipliedAlpha: true, side: THREE.DoubleSide, ...options }))
      mesh.renderOrder = order
      mesh.frustumCulled = false
      this.group.add(mesh)
    }
    const air = { depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor } as const
    add(quads([[0, 0.4, 0, ALL]]), 1, AIR_VERTEX, AIR, air)
    add(g, 2, CITY_VERTEX, CITY, {}, { uFlip: { value: -1 } })
    add(new THREE.PlaneGeometry(EDGE * 2.02, EDGE * 2.02).rotateX(-Math.PI / 2), 3, FLOOR_VERTEX, FLOOR, { depthWrite: false })
    const part = (from: number, count: number) => {
      const p = new THREE.BufferGeometry().setIndex(g.index)
      for (const [name, data] of Object.entries(g.attributes)) p.setAttribute(name, data)
      p.setDrawRange(from, count)
      return p
    }
    add(part(0, m.last), 4, CITY_VERTEX, CITY, {}, { uFlip: { value: 1 } })
    add(quads([...places.map((_, i) => [Math.sin(angleOf(i)) * RING, TOPS[i] * 0.42, Math.cos(angleOf(i)) * RING, i] as const), [0, SIGN * 0.86, 0, CENTRE]]), 5, AIR_VERTEX, AIR, air)
    // The one in the middle stands in front of all that glow, which would bleach the colours of its logo.
    add(part(m.last, m.index.length - m.last), 6, CITY_VERTEX, CITY, {}, { uFlip: { value: 1 } })
    this.group.visible = false
  }

  /** Have everything compiled before it is needed, one after another. */
  async prepare(renderer: THREE.WebGLRenderer, camera: THREE.Camera, scene: THREE.Scene) {
    for (const mesh of [...this.group.children]) await renderer.compileAsync(mesh, camera, scene)
  }
  fit(view: View) {
    this.stand = standing(view)
  }
  /** Send light outwards over the city. */
  pulse() {
    this.u.uPulse.value = 0
  }
  /** Turn a place to the front, for someone who gets to it with the keyboard. */
  face(i: number | null) {
    this.facing = i
  }
  drag(dx: number, seconds: number) {
    this.facing = null
    const by = dx / (this.stand.r * 0.9)
    this.spin += by
    this.speed = clamp(by / seconds, -4, 4)
  }

  update(dt: number, view: View, camera: THREE.PerspectiveCamera, { on, through, hole, tip, lit, place }: CityScore) {
    const { group, u, stand } = this
    // It goes down again when another page opens, and comes up when the reader is back.
    this.there = damp(this.there, on ? 1 : 0, on ? 2.4 : 6, dt)
    group.visible = through > 0.04 && this.there > 0.01
    if (!group.visible) return false

    // Straight above it at first, and never larger than the hole it is seen through.
    const wide = Math.min(view.w, view.stage) * 0.4
    const seen = through >= 1 ? wide : wide * (1 - Math.exp((-hole.r * 0.86) / wide))
    const t = easeInOut(clamp(tip))
    const [fx, fy] = through >= 1 ? [view.w / 2, view.h / 2] : [hole.x, hole.y]
    const r = mix(seen, stand.r, t)
    const z = -FAR * (1 - t)
    this.step = r / EDGE
    group.scale.setScalar(((r / view.unit / EDGE) * (8 - z)) / 8)
    group.position.set(0, 0, z)
    u.uShift.value.set((mix(fx, stand.x, t) / view.w) * 2 - 1, 1 - (mix(fy, stand.y, t) / view.h) * 2)

    if (!this.held) {
      if (this.facing !== null) {
        const to = wrap(-turnOf(this.facing) - this.spin, Math.PI * 2)
        this.spin += to * (1 - Math.exp(-3.4 * dt))
        this.speed = 0
      } else {
        this.speed = damp(this.speed, place === null ? SPEED : 0, Math.abs(this.speed) > 0.3 ? 1.5 : 5, dt)
        this.spin += this.speed * dt
      }
    }
    const lean = mix(Math.PI / 2, stand.tilt, t)
    group.rotation.set(lean, this.spin - (1 - t) * 2.1, 0, "XYZ")
    group.updateMatrixWorld()

    camera.updateMatrixWorld()
    group.worldToLocal(u.uEye.value.copy(camera.position))
    q.copy(group.quaternion).invert()
    u.uMoon.value.set(-0.62, 0.66, 0.42).normalize().applyQuaternion(q)
    // From above it is lit from above.
    if (t < 1) u.uMoon.value.lerp(at.set(0, 1, 0), (1 - t) * 0.6).normalize()
    u.uRise.value = (smooth(0.02, 0.86, tip) * 0.88 + smooth(0.2, 0.9, through) * 0.12) * this.there
    u.uShow.value = smooth(0.04, 0.24, through) * smooth(0, 0.5, this.there)
    u.uSize.value = r / view.unit / EDGE
    u.uPulse.value = Math.min(40, u.uPulse.value + dt * 9)
    const now = new Date()
    u.uClock.value.set(((now.getHours() % 12) + now.getMinutes() / 60) * (Math.PI / 6), (now.getMinutes() + now.getSeconds() / 60) * (Math.PI / 30))
    let all = 1
    places.forEach((_, i) => {
      const on = isLit(lit, i)
      u.uLit.value[i] = damp(u.uLit.value[i], on ? 1 : place === i ? 0.34 : 0, on ? 1.5 : 5, dt)
      all = Math.min(all, on ? u.uLit.value[i] : 0)
    })
    u.uAll.value = smooth(0.7, 1, all)
    // The lights are always on in the middle.
    u.uLit.value[CENTRE] = damp(u.uLit.value[CENTRE], 1, 1.5, dt)

    const there = smooth(0.8, 1, tip)
    this.marks.forEach((m, i) => {
      this.onto(m, at.copy(spot(i, i === CENTRE ? PEAK : TOPS[i] + 0.12)).applyMatrix4(group.matrixWorld).project(camera), view)
      m.front = i === CENTRE ? 0 : Math.cos(angleOf(i) + this.spin)
      m.show = there * (view.tall && i !== CENTRE ? smooth(-0.12, 0.3, m.front) : 1)
    })
    const { x, y } = this.onto(foot, at.set(0, SIGN, 0).applyMatrix4(group.matrixWorld).project(camera), view)
    Object.assign(this.sign, { left: x - this.step * 1.15, right: x + this.step * 1.15, top: y - this.step * 0.4, bottom: y + this.step * 0.4 })
    return true
  }

  /** From what the camera makes of a point to where it is in the window. */
  private onto<T extends { x: number; y: number }>(out: T, { x, y }: THREE.Vector3, view: View) {
    const shift = this.u.uShift.value
    out.x = ((x + shift.x) * 0.5 + 0.5) * view.w
    out.y = (0.5 - (y + shift.y) * 0.5) * view.h
    return out
  }

  /** The place at this point of the window, if there is one. The nearest comes first. */
  pick(x: number, y: number, view: View, camera: THREE.Camera) {
    let best: number | null = null
    this.marks.forEach((m, i) => {
      const { x: bx, y: by } = this.onto(foot, at.copy(spot(i, 0)).applyMatrix4(this.group.matrixWorld).project(camera), view)
      const k = clamp(((x - bx) * (m.x - bx) + (y - by) * (m.y - by)) / Math.max(1, (m.x - bx) ** 2 + (m.y - by) ** 2))
      const near = Math.hypot(x - mix(bx, m.x, k), y - mix(by, m.y, k)) < this.step * (i === CENTRE ? 1.15 : 1.75)
      if (near && (best === null || m.front > this.marks[best].front)) best = i
    })
    return best
  }

  dispose() {
    for (const o of this.group.children as THREE.Mesh[]) {
      o.geometry.dispose()
      ;(o.material as THREE.Material).dispose()
    }
  }
}
