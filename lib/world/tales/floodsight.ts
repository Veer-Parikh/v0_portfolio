import * as THREE from "three"
import { chance, mix, smooth } from "../math"
import { block, ease, Many, part, rest, rgb, Stage, type Beat, type Tale } from "./set"

/*
 * FloodSight. A valley with a river, cut out of the ground like a cake, and a satellite above it. The
 * landscape is made up: the project's own satellite pictures may not be shown here.
 */

const W = 11
const D = 7.4
const RIVER = -0.16

const NX = 200
const NZ = 134

/** Smooth noise from a small table, the same on every visit. */
const TABLE = Float32Array.from({ length: 4096 }, (_, i) => chance(i + 0.5))
const grain = (x: number, y: number) => {
  const [i, j] = [Math.floor(x), Math.floor(y)]
  const [u, v] = [x - i, y - j]
  const [a, b] = [u * u * (3 - 2 * u), v * v * (3 - 2 * v)]
  const at = (p: number, q: number) => TABLE[((p * 57 + q * 1013) % 4096 + 4096) % 4096]
  return mix(mix(at(i, j), at(i + 1, j), a), mix(at(i, j + 1), at(i + 1, j + 1), a), b)
}
const hills = (x: number, y: number) =>
  grain(x, y) * 0.55 + grain(x * 2.1 + 4, y * 2.1 + 4) * 0.28 + grain(x * 4.3 + 9, y * 4.3 + 9) * 0.12 + grain(x * 9 + 2, y * 9 + 2) * 0.05

/** Height of the land in the first or the second valley. */
function valley(x: number, z: number, which: number) {
  const [p, q] = which ? [z * 1.2 + 1.1, x * 0.85 - 0.6] : [x, z]
  const away = Math.abs(q - (1.05 * Math.sin(p * 0.62 + 0.5 + which * 1.7) + 0.42 * Math.sin(p * 1.45 + which * 3)))
  const side = smooth(0.5, 3.6, away)
  let h = side * (0.35 + 2.1 * hills(x * 0.62 + which * 21, z * 0.62 + which * 21)) + 0.3 * hills(x * 1.1 + which * 7, z * 1.1 + 3) * smooth(0.2, 1.4, away)
  // Where the river runs, and a lake beside it.
  h -= 0.42 * (1 - smooth(0.12, 0.5, away))
  const lake = Math.hypot((p + 2.9) * 0.8, (q - (which ? -1.9 : 2.15)) * 1.25)
  return mix(h, -0.38, 1 - smooth(0.45, 1.05, lake))
}

/** The land here, on its way from the first valley to the second from one side to the other. */
const LAND = /* glsl */ `
uniform float uValley, uLevel;
attribute float aEdge;
attribute vec2 aHigh;
attribute vec4 aSlope;
varying float vEdge, vLand;
float turning(float x) { return smoothstep(0., 1., clamp(uValley * 1.9 - (x / ${W.toFixed(1)} + .5) * .9, 0., 1.)); }
float land(float x) { float t = turning(x); return mix(aHigh.x, aHigh.y, t) + sin(t * 3.14159) * .5; }
vec3 side(vec3 p) { return abs(p.x) / ${(W / 2).toFixed(2)} > abs(p.z) / ${(D / 2).toFixed(2)} ? vec3(sign(p.x), 0., 0.) : vec3(0., 0., sign(p.z)); }`

/** What the scan says about a place. `h` is the height of the land there. */
const SORT = /* glsl */ `
uniform float uScan, uSure, uLevel;
varying float vEdge, vLand;
uniform float uBeam;
float grain(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y);
}
const vec3 FLOODED = vec3(.95, .16, .03), ALWAYS = vec3(.02, .13, .72);
vec3 sorted(vec2 p, float h, vec3 plain) {
  // Small squares, like the pixels it works with.
  vec2 cell = floor(p * 9.) / 9. + .055;
  float dry = step(uLevel, h);
  vec3 c = mix(mix(FLOODED, ALWAYS, step(h, ${RIVER.toFixed(2)})), plain, dry);
  // In a valley it has never seen it also marks ground that is only low and wet.
  float wrong = dry * step(h, uLevel + .34) * step(.52, grain(cell * 2.3 + 40.)) * uSure;
  float lines = step(.5, fract((p.x + p.y) * 5.));
  return mix(c, mix(FLOODED, plain * .6, lines), wrong);
}`

/** Heights of both valleys, which are worked out before the world is built. */
let heights: Float32Array[] = []
export async function before() {
  if (heights.length) return
  const made = [0, 1].map(() => new Float32Array((NX + 1) * (NZ + 1)))
  let since = performance.now()
  for (let z = 0; z <= NZ; z++) {
    for (let x = 0; x <= NX; x++) made.forEach((h, which) => (h[z * (NX + 1) + x] = valley((x / NX - 0.5) * W, (z / NZ - 0.5) * D, which)))
    if (performance.now() - since < 5) continue
    await rest()
    since = performance.now()
  }
  heights = made
}

/** A grid with a wall round its edge that goes down to the bottom of the block, and the first valley as a picture. */
function slab() {
  const [cols, rows] = [NX + 3, NZ + 3]
  const g = new THREE.PlaneGeometry(W, D, NX + 2, NZ + 2).rotateX(-Math.PI / 2)
  const p = g.attributes.position
  const edge = new Float32Array(p.count)
  const high = new Float32Array(p.count * 2)
  const slope = new Float32Array(p.count * 4)
  const [dx, dz] = [W / NX, D / NZ]
  const within = (v: number, most: number) => Math.min(Math.max(v, 0), most)
  for (let i = 0; i < p.count; i++) {
    const [c, r] = [i % cols, Math.floor(i / cols)]
    edge[i] = c === 0 || r === 0 || c === cols - 1 || r === rows - 1 ? 1 : 0
    const [x, z] = [within(c - 1, NX), within(r - 1, NZ)]
    p.setXYZ(i, (x / NX - 0.5) * W, 0, (z / NZ - 0.5) * D)
    heights.forEach((h, k) => {
      const at = (u: number, v: number) => h[within(v, NZ) * (NX + 1) + within(u, NX)]
      high[i * 2 + k] = at(x, z)
      slope[i * 4 + k * 2] = (at(x - 1, z) - at(x + 1, z)) / (2 * dx)
      slope[i * 4 + k * 2 + 1] = (at(x, z - 1) - at(x, z + 1)) / (2 * dz)
    })
  }
  g.setAttribute("aEdge", new THREE.BufferAttribute(edge, 1))
  g.setAttribute("aHigh", new THREE.BufferAttribute(high, 2))
  g.setAttribute("aSlope", new THREE.BufferAttribute(slope, 4))
  const map = new THREE.DataTexture(heights[0], NX + 1, NZ + 1, THREE.RedFormat, THREE.FloatType)
  map.needsUpdate = true
  return { g, map }
}

export default class FloodSight implements Tale {
  readonly set = new Stage(8.5)
  readonly shots = [
    { look: [0, 0.9, 0], yaw: 0.45, tip: 0.5, wide: 7.2, high: 4.6 },
    { look: [0, 0.5, 0], yaw: 0.22, tip: 0.8, wide: 7, high: 4.6 },
    { look: [0, 1.4, 0], yaw: -0.35, tip: 0.44, wide: 7.2, high: 4.6 },
    { look: [0, 0.3, 0], yaw: 0.14, tip: 0.96, wide: 6.9, high: 4.6 },
  ] as const
  private u = {
    uValley: { value: 0 },
    uLevel: { value: RIVER },
    uScan: { value: -9 },
    uSure: { value: 0 },
    uBeam: { value: 0 },
    uTaken: { value: 0 },
  }
  private satellite = new THREE.Group()
  private clouds: Many
  private puffs: { x: number; y: number; z: number; r: number; k: number }[] = []
  private picture: THREE.Mesh
  private beam: THREE.Mesh

  constructor() {
    const { set, u } = this
    set.ground(-1.25)
    const { g, map } = slab()
    set.mesh(g, {
      head: LAND,
      uniforms: u,
      move: /* glsl */ `
  vEdge = aEdge;
  vLand = land(p.x);
  vec2 lean = mix(aSlope.xy, aSlope.zw, turning(p.x));
  n = aEdge > .5 ? side(p) : normalize(vec3(lean.x, 1., lean.y));
  p.y = aEdge > .5 ? -1.25 : vLand;`,
      tools: SORT,
      paint: /* glsl */ `
  float h = vLocal.y;
  shine = .12;
  if (vEdge > .002) {
    // The cut shows what the ground is made of.
    float bed = h * 5. + .5 * grain(vec2(vLocal.x + vLocal.z, h) * 1.4);
    colour = mix(vec3(.12, .17, .12), vec3(.22, .25, .15), step(.5, fract(bed))) * mix(.75, 1.1, smoothstep(-1.2, .4, h));
  } else {
    vec3 plain = mix(vec3(.13, .26, .12), vec3(.42, .52, .24), smoothstep(-.1, 1.7, h));
    plain = mix(plain, vec3(.72, .74, .55), smoothstep(1.5, 2.2, h));
    // Lines of equal height, as on a map.
    float step5 = h * 6.;
    float line = 1. - smoothstep(0., fwidth(step5) * 1.3, abs(fract(step5 - .5) - .5));
    plain *= 1. - line * .38;
    vec3 pale = mix(vec3(.3, .36, .24), vec3(.55, .6, .42), smoothstep(-.1, 1.7, h)) * (1. - line * .25);
    float done = step(vLocal.x, uScan);
    colour = mix(plain, sorted(vLocal.xz, h, pale), done);
    glow += vec3(.75, 1., .5) * exp(-abs(vLocal.x - uScan) * 16.) * uBeam;
  }`,
    })
    set.mesh(g, {
      airy: true,
      head: `uniform float uTime;\n${LAND}`,
      uniforms: u,
      move: /* glsl */ `
  vEdge = aEdge;
  vLand = land(p.x);
  p.y = uLevel + .012 * sin(p.x * 5. + uTime * 1.6) * sin(p.z * 4. - uTime * 1.2);
  n = vec3(0., 1., 0.);
  if (aEdge > .5) { p.y = min(vLand, p.y); n = side(p); }`,
      tools: SORT,
      paint: /* glsl */ `
  if (vLand > uLevel + .015) discard;
  float deep = smoothstep(0., .5, uLevel - vLand);
  vec3 water = mix(vec3(.16, .5, .5), vec3(.02, .17, .24), deep);
  float done = step(vLocal.x, uScan) * step(vEdge, .5);
  colour = mix(water, sorted(vLocal.xz, vLand, water), done);
  glow = colour * done * .16 + vec3(.75, 1., .5) * exp(-abs(vLocal.x - uScan) * 16.) * uBeam;
  shine = mix(2.2, .5, done);
  rough = .04;
  alpha = mix(mix(.72, .95, deep), .96, done);`,
      options: { transparent: true, depthWrite: false },
    }).renderOrder = 2

    // The satellite: a gold box, a dish and two wings.
    const sat = new Many(set, block(), 9, { round: 0.02 })
    const gold = rgb("#d9a441")
    const blue = rgb("#16305c")
    const white = rgb("#e9ecef")
    sat.size(0, 0.5, 0.46, 0.7).tint(0, gold)
    sat.place(1, 0, 0.28, 0).size(1, 0.3, 0.1, 0.4).tint(1, white)
    sat.place(2, 0, -0.29, 0).size(2, 0.95, 0.05, 0.34).tint(2, white)
    for (let i = 0; i < 6; i++) sat.place(3 + i, (i < 3 ? -1 : 1) * (0.62 + (i % 3) * 0.52), 0, 0).size(3 + i, 0.48, 0.03, 0.62).turn(3 + i, 0.5, 0, 0).tint(3 + i, blue)
    sat.flush()
    this.satellite.add(sat.mesh)
    set.floor.add(this.satellite)
    this.beam = set.mesh(new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0).rotateY(Math.PI / 2), {
      airy: true,
      uniforms: u,
      tools: "uniform float uBeam;",
      paint: /* glsl */ `
  colour = vec3(0.);
  shine = 0.;
  float across = abs(vUv.x - .5) * 2.;
  float cone = smoothstep(1., .9, across / max(1. - vUv.y, .02));
  glow = vec3(.75, 1., .5) * .55 * cone * uBeam * (.35 + .65 * vUv.y);
  alpha = cone * uBeam * .22;`,
      options: { transparent: true, depthWrite: false, side: THREE.DoubleSide },
    })
    this.beam.renderOrder = 6

    for (let c = 0; c < 9; c++)
      for (let k = 0; k < 6; k++) {
        const r = 0.5 + chance(c * 7 + k) * 0.62
        this.puffs.push({
          x: ((c % 3) - 1) * 3.6 + (chance(c + 3) - 0.5) + (k - 2.5) * 0.52,
          y: 1.95 + chance(c * 9 + k + 2) * 0.3,
          z: (Math.floor(c / 3) - 1) * 2.35 + (chance(c + 11) - 0.5) * 0.8 + (chance(c * 5 + k) - 0.5) * 0.9,
          r,
          k: c,
        })
      }
    this.clouds = new Many(set, new THREE.SphereGeometry(1, 20, 14), this.puffs.length, { paint: "shine = 0.; glow = colour * .12 * (1. - dusk);" })

    // What radar saw: a flat picture in greys that is held up above the clouds.
    this.picture = set.mesh(new THREE.BoxGeometry(W * 0.8, 0.05, D * 0.8), {
      uniforms: { ...u, uMap: { value: map } },
      tools: "uniform float uTaken, uLevel;\nuniform sampler2D uMap;",
      paint: /* glsl */ `
  shine = .25;
  colour = vec3(.06);
  if (vNormal.y > .5) {
    vec2 at = vLocal.xz / .8;
    vec2 cell = floor(at * 11.) / 11. + .045;
    float h = texture2D(uMap, cell / vec2(11., 7.4) + .5).r;
    float speck = pow(hash(cell * 3.7), 1.6);
    float grey = mix(.1 + .62 * speck * smoothstep(-.4, 1.8, h + .5), .012 + .05 * speck * speck, step(h, uLevel));
    float taken = step(at.x, (uTaken - .5) * ${(W + 0.6).toFixed(2)});
    colour = mix(vec3(.05), vec3(grey * 1.05, grey * 1.1, grey), taken);
    glow = colour * .35 * taken + vec3(.75, 1., .5) * exp(-abs(at.x - (uTaken - .5) * ${(W + 0.6).toFixed(2)}) * 14.) * step(uTaken, .999) * step(.001, uTaken);
  }`,
    })
  }

  update({ b, time }: Beat) {
    const { u, satellite } = this
    const [one, two, three] = [part(0, b), part(1, b), part(2, b)]
    // The water comes up, is sorted, and goes down again before the second valley floods.
    const rise = ease(one, 0, 0.42) * (1 - ease(three, 0.02, 0.2)) + ease(three, 0.34, 0.55)
    u.uLevel.value = mix(RIVER, 0.36, Math.min(1, rise))
    u.uValley.value = ease(three, 0.12, 0.42)
    const sweep = b < 2 ? ease(one, 0.46, 0.96) : ease(three, 0.56, 0.96)
    // The first sorting is wiped off again by the clouds.
    const gone = b >= 1 && b < 2 ? ease(two, 0.05, 0.3) : 0
    const at = b >= 2 && three < 0.5 ? -9 : mix(-6.2, 6.2, sweep) - gone * 13
    u.uScan.value = at
    u.uSure.value = b > 2 ? 1 : 0
    const working = sweep > 0 && sweep < 1 ? 1 : 0
    u.uTaken.value = ease(two, 0.36, 0.86)
    const taking = u.uTaken.value > 0 && u.uTaken.value < 1 ? 1 : 0
    u.uBeam.value = working

    // It stays over the land and looks sideways to the edges, so that it never flies through the words.
    const x = working ? at * 0.62 : taking ? (u.uTaken.value - 0.5) * W * 0.8 : Math.sin(time * 0.24) * 3.4
    satellite.position.x += (x - satellite.position.x) * (working || taking ? 1 : 0.05)
    satellite.position.y = 4.05 + Math.sin(time * 0.7) * 0.07
    satellite.rotation.set(0, 0.25 + Math.sin(time * 0.3) * 0.1, Math.sin(time * 0.5) * 0.05)
    this.beam.visible = working + taking > 0
    this.beam.position.set(satellite.position.x, 3.75, 0)
    const aside = working ? at - satellite.position.x : 0
    this.beam.rotation.z = Math.atan2(aside, 3.9)
    const reach = taking ? 1.2 : Math.hypot(3.9, aside)
    this.beam.scale.set(1, reach, taking ? D * 0.82 : D)

    const cover = ease(two, 0, 0.32) * (1 - ease(three, 0, 0.25))
    const white = rgb("#cfd6d2")
    this.puffs.forEach((p, i) => {
      const away = (1 - cover) * (p.x < 0 ? -1 : 1) * 9
      this.clouds.place(i, p.x + away + Math.sin(time * 0.2 + p.k) * 0.25, p.y + Math.sin(time * 0.5 + p.k * 2) * 0.05, p.z)
      this.clouds.size(i, p.r * 1.15 * Math.min(1, cover * 1.6), p.r * 0.72 * Math.min(1, cover * 1.6), p.r * Math.min(1, cover * 1.6)).tint(i, white)
    })
    this.clouds.mesh.visible = cover > 0
    this.clouds.flush()

    const up = ease(two, 0.22, 0.45) * (1 - ease(three, 0, 0.2))
    this.picture.visible = up > 0
    this.picture.position.set(0, mix(1.2, 3.05, up), 0)
    this.picture.scale.setScalar(Math.max(0.001, up))
    this.picture.rotation.x = 0
  }
}
