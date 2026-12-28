import * as THREE from "three"
import { at, halfOf, words } from "../lettering"
import { HOME } from "../rooms"
import { CHANGES, PIECES, RISE, stacks } from "./cues"
import { DISTANCE, type View } from "./kit"
import { CRUMB, DISC, inks, make } from "./materials"
import { chance, clamp, damp, smooth } from "./math"
import { BACK } from "./nameplate"
import type { Act, Moment } from "./opening"

/*
 * 5,000 pieces. The name crumbles into tiny discs. They stand as a crowd, stack up as the teams of a
 * hackathon, and come together as one great disc that spins away into the distance. Where each disc
 * goes in every picture is worked out once; the graphics card does all of the moving.
 */

/** Places on the letters, spread evenly over all of their strokes: which word, and where in it. */
export function onLetters(count: number) {
  const strokes = words.flatMap((w, word) =>
    w.letters.flatMap((l) => [
      ...l.strokes.map((stroke) => ({ word, stroke, x: l.x, y: 0 })),
      ...(l.dot ? [{ word, stroke: l.dot.stroke, x: l.x + l.dot.x, y: l.dot.y }] : []),
    ]),
  )
  const runs = strokes.flatMap((s) => s.stroke.steps.map((step) => ({ ...s, step, area: step.length * halfOf(s.stroke) })))
  const all = runs.reduce((sum, r) => sum + r.area, 0)
  let i = 0
  let before = 0
  return Array.from({ length: count }, (_, k) => {
    const want = ((k + 0.5) / count) * all
    while (i < runs.length - 1 && want > before + runs[i].area) before += runs[i++].area
    const { step, stroke, word, x, y } = runs[i]
    const p = at(step, ((want - before) / runs[i].area) * step.length, (chance(k + 11) * 2 - 1) * halfOf(stroke) * 0.94)
    return { word, x: p.x + x, y: p.y + y }
  })
}

/** How far the crowd's floor and the stacks' tops are tipped towards the reader. */
const LEAN = 0.22
const TIP = 0.3

export class Pieces implements Act {
  readonly group = new THREE.Group()
  readonly labels = []
  part = { title: true, fall: 0, crumbled: -1e3, dark: false, calm: false }
  night = false
  private letters = onLetters(PIECES)
  private at: Record<"aName" | "aCrowd" | "aStack" | "aWheel", THREE.InstancedBufferAttribute>
  private u = {
    uInks: inks(HOME),
    uEdge: { value: -1e3 },
    /** How far behind the edge a disc has got to where it is going. */
    uTail: { value: 1 },
    uGo: { value: new THREE.Vector3() },
    uHand: { value: new THREE.Vector3() },
    uShape: { value: new THREE.Vector4() },
    uTurn: { value: 0 },
    uAspect: { value: 1 },
  }
  private size = ""
  /** Where the pointer was, and how briskly it has been moving. */
  private was = new THREE.Vector2()
  private brisk = 0

  constructor() {
    const g = new THREE.InstancedBufferGeometry()
    g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    const add = (name: string, size: number) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(PIECES * size), size)
      g.setAttribute(name, a)
      return a
    }
    this.at = { aName: add("aName", 3), aCrowd: add("aCrowd", 3), aStack: add("aStack", 4), aWheel: add("aWheel", 3) }
    const seed = add("aSeed", 4)
    for (let i = 0; i < PIECES; i++) seed.setXYZW(i, chance(i + 1), chance(i + 5001), chance(i + 10001), chance(i + 15001))
    g.instanceCount = PIECES
    const material = make(
      /* glsl */ `
uniform vec3 uInks[2];
varying vec2 vCorner;
varying vec3 vAcross, vRadial;
varying vec3 vHot;
${DISC}
void main() {
  float r = length(vCorner);
  float aa = fwidth(r);
  float cover = (1. - smoothstep(1. - aa, 1., r)) * mix(1., smoothstep(.17, .17 + aa, r), smoothstep(.5, .15, aa));
  if (cover < .04) discard;
  vec3 v = normalize(cameraPosition - vPos);
  vec3 n = normalize(vNormal);
  n *= sign(dot(n, v) + 1e-5);
  // By itself each has its own rainbow. Together they share one.
  vec3 radial = normalize(mix(normalize(vAcross + 1e-5), vRadial, vHot.y) + 1e-5);
  vec3 h = reflect(-v, n);
  vec3 g = grating(v, radial, normalize(cross(n, radial)), mix(6., 16., vHot.z));
  vec3 ink = mix(uInks[0], uInks[1], dusk);
  vec3 c = ink * mix(.3, .16, dusk) * shade(n, vPos) + studio(h, .14) * (fresnel(dot(n, v), .04) * .8 + .035) + glint(h, vPos, 40.) * .1;
  c += g * (1.05 + .65 * max(vHot.y, vHot.z));
  // One stack has a colour for every height. The others stay out of its way.
  vec3 own = textureLod(uSpectrum, vec2(mix(660., 425., clamp(vHot.x, 0., 1.)) / 3400., .5), 0.).rgb;
  c = mix(c, own * (.62 + .5 * glint(h, vPos, 6.)) + .02, step(0., vHot.x));
  gl_FragColor = vec4(display(c), cover);
}`,
      this.u,
      {
        side: THREE.DoubleSide,
        alphaToCoverage: true,
        vertexShader: /* glsl */ `
attribute vec3 aName, aCrowd, aWheel;
attribute vec4 aStack, aSeed;
uniform float uEdge, uTail, uTurn, uAspect, uTime;
uniform vec3 uGo, uHand;
/* Radius of a disc in each of the pictures. */
uniform vec4 uShape;
varying vec3 vPos, vNormal, vAcross, vRadial;
varying vec2 vCorner;
varying vec3 vHot;
${CRUMB}
float ease(float t) { return t * t * (3. - 2. * t); }
/* The same change, sooner for some than for others. */
float late(float t, float after) { return ease(clamp(t * 1.55 - after * .55, 0., 1.)); }
mat3 about(vec3 a, float t) {
  float s = sin(t), c = cos(t), k = 1. - c;
  return mat3(
    a.x * a.x * k + c, a.x * a.y * k + a.z * s, a.x * a.z * k - a.y * s,
    a.x * a.y * k - a.z * s, a.y * a.y * k + c, a.y * a.z * k + a.x * s,
    a.x * a.z * k + a.y * s, a.y * a.z * k - a.x * s, a.z * a.z * k + c);
}
void main() {
  float loose = clamp((uEdge - aName.x - crumb(aName.xy)) / uTail, 0., 1.);
  float a = ease(loose);
  float b = late(uGo.x, aSeed.x);
  float c = late(uGo.y, aSeed.y);
  float d = late(uGo.z, aWheel.x / 2.4 * .7);

  // The crowd does a wave now and then.
  vec3 crowd = aCrowd;
  float hop = exp(-pow((aCrowd.x - (fract(uTime * .11) * 2. - 1.) * 16.) * .55, 2.));
  crowd.y += hop * .2;
  float round = aWheel.y + uTurn * (1. + d * 3.);
  vec3 wheel = vec3(cos(round) * aWheel.x, sin(round) * aWheel.x, aWheel.z);
  // Further off, and still wheeling, until they are where the real discs come from.
  wheel.z -= d * d * 78.;

  vec3 p = mix(mix(mix(aName, crowd, a), aStack.xyz, b), wheel, c);
  vec3 way = vec3(cos(aSeed.z * 6.2832), sin(aSeed.z * 6.2832) * .75 + .3, aSeed.w * 1.5);
  float flying = sin(a * 3.14159) + sin(b * 3.14159) + sin(c * 3.14159);
  p += way * flying * vec3(1.5, 1., 1.6);

  float lean = mix(mix(mix(0., ${LEAN.toFixed(2)}, a), ${(TIP - Math.PI / 2).toFixed(4)}, b), 0., c);
  float size = mix(mix(mix(uShape.x, uShape.y, a), uShape.z, b), uShape.w, c) * smoothstep(0., .05, loose) * (1. - smoothstep(.9, 1., d));

  // The pointer goes through them like a hand.
  vec4 seen = projectionMatrix * viewMatrix * vec4(p, 1.);
  vec2 off = (seen.xy / seen.w - uHand.xy) * vec2(uAspect, 1.);
  float push = exp(-dot(off, off) * 26.) * uHand.z * (1. - d);
  p.xy += off / (length(off) + .03) * push * .055 * seen.w;
  p.z += push * .5;

  vec3 axis = normalize(aSeed.xyz - .5 + vec3(0., 1e-3, 0.));
  mat3 turn = about(axis, flying * (3. + aSeed.w * 7.) + push * 2.2 + (aSeed.y - .5) * .35 * (1. - b) + hop * a * (1. - b) * .5) * about(vec3(1., 0., 0.), lean);
  vec3 q = turn * vec3(position.xy, 0.);
  vPos = p + q * size;
  vNormal = turn[2];
  vAcross = q;
  // The colours of a crowd run through it in broad bands, and those of the great disc go round it.
  float band = aCrowd.x * .34 + aCrowd.z * .1 + uTime * .12;
  vRadial = mix(turn * vec3(cos(band), sin(band), 0.), vec3(cos(round), sin(round), 0.), c);
  vCorner = position.xy;
  vHot = vec3(b * (1. - c) > .5 ? aStack.w : -1., max(a * (1. - b) * .9, c), c);
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.);
}`,
      },
    )
    const mesh = new THREE.Mesh(g, material)
    mesh.frustumCulled = false
    this.group.add(mesh)
  }

  /** Work out where everything goes, for a window of this shape. */
  private settle(view: View, title: Moment["title"]) {
    const size = [view.w, view.h, ...title.flatMap((t) => [t.x, t.y, t.size])].join()
    if (size === this.size || !title.length) return
    this.size = size
    const { aName, aCrowd, aStack, aWheel } = this.at
    this.letters.forEach(({ word, x, y }, i) => {
      const t = title[word]
      aName.setXYZ(i, t.x + x * t.size, t.y + y * t.size, BACK - chance(i + 21) * 0.1 * t.size)
    })

    // The crowd: a stadium. Its rows curve round the reader, and each is a little higher than the one before.
    const rows = view.tall ? 88 : 40
    const near = 8.3
    const between = view.tall ? 0.2 : 0.34
    const reach = Math.atan(view.half / DISTANCE) * (view.tall ? 1.02 : 0.99)
    const long = Array.from({ length: rows }, (_, r) => near + r * between)
    const sum = long.reduce((a, b) => a + b)
    let row = 0
    let first = 0
    let many = Math.round((long[0] / sum) * PIECES)
    for (let i = 0; i < PIECES; i++) {
      if (i >= first + many && row < rows - 1) {
        first += many
        many = ++row < rows - 1 ? Math.round((long[row] / sum) * PIECES) : PIECES - first
      }
      const from = long[row] + (chance(i + 41) - 0.5) * between * 0.3
      const round = (((i - first + 0.5 + (chance(i + 31) - 0.5) * 0.5) / many) * 2 - 1) * reach
      const foot = view.tall ? -1.75 : -2.5
      aCrowd.setXYZ(i, Math.sin(round) * from, foot + (from - near) * Math.sin(LEAN), DISTANCE - Math.cos(round) * from)
    }

    // The stacks: one row, or a few on a narrow screen.
    const { counts, mine } = stacks()
    const each = view.tall ? 10 : counts.length
    const gap = (view.half * (view.tall ? 1.8 : 1.74)) / each
    const tall = (view.tall ? 1.3 : 3.3) / Math.max(...counts)
    let i = 0
    counts.forEach((count, s) => {
      const back = Math.floor(s / each)
      for (let k = 0; k < count; k++, i++)
        aStack.setXYZW(
          i,
          ((s % each) - (each - 1) / 2) * gap + (chance(i + 51) - 0.5) * gap * 0.07,
          (view.tall ? 0.35 - back * 0.75 : -2.05) + k * tall,
          back * 0.35 + (chance(i + 61) - 0.5) * 0.02,
          s === mine ? k / count : -1,
        )
    })

    // The great disc: rings of them, more in each ring than in the one inside it.
    const radius = view.tall ? view.half * 0.92 : 2.15
    const hole = radius * 0.2
    const rings = 24
    const share = Array.from({ length: rings }, (_, r) => hole + ((radius - hole) * (r + 0.5)) / rings)
    const all = share.reduce((a, b) => a + b)
    let ring = 0
    let start = 0
    for (let j = 0; j < PIECES; j++) {
      while (ring < rings - 1 && j >= start + Math.round((share[ring] / all) * PIECES)) start += Math.round((share[ring++] / all) * PIECES)
      const many = ring < rings - 1 ? Math.round((share[ring] / all) * PIECES) : PIECES - start
      // Taken in an order that has them come from everywhere.
      const to = (j * 1789) % PIECES
      aWheel.setXYZ(to, share[ring], ((j - start) / many) * Math.PI * 2, (chance(j + 71) - 0.5) * 0.02)
    }
    for (const a of Object.values(this.at)) a.needsUpdate = true

    this.u.uShape.value.set(title[0].size * 0.034, view.tall ? 0.026 : 0.066, gap * 0.41, (radius - hole) / rings / 1.75)
  }

  update({ p, dt, view, lamp, time, hand, title }: Moment) {
    this.settle(view, title)
    const { u, part } = this
    const share = ([from, to]: readonly [number, number]) => clamp((p - from) / (to - from))
    const edge = view.half + 0.9
    const tail = (u.uTail.value = view.half)
    // The last to go have to have time to get there.
    const edgeAt = p <= CHANGES.crumble[0] ? -1e3 : -edge + share(CHANGES.crumble) * (edge * 2 + tail)
    part.crumbled = p < 0.5 ? edgeAt : -1e3
    part.title = p < 0.5
    part.fall = p < 0.5 ? 0 : 1 - smooth(RISE, 1, p)
    u.uEdge.value = edgeAt
    u.uGo.value.set(share(CHANGES.stacks), share(CHANGES.wheel), share(CHANGES.away))
    u.uAspect.value = view.w / view.h
    u.uTurn.value = time * 0.25 + p * 14
    // They close up again behind a hand that has come to rest.
    const speed = hand ? Math.hypot(lamp.x - this.was.x, lamp.y - this.was.y) / Math.max(dt, 0.004) : 0
    this.was.copy(lamp)
    this.brisk = damp(this.brisk, smooth(0.05, 0.9, speed), speed > this.brisk ? 9 : 1.6, dt)
    u.uHand.value.set(lamp.x, lamp.y, this.brisk)
  }
}
