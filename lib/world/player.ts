import * as THREE from "three"
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js"
import { parts } from "../content"
import { discGeometry } from "./collection"
import { PLAYER, RISE } from "./cues"
import type { Shadows } from "./ground"
import { turn } from "./kit"
import { clear, disc, glass, make } from "./materials"
import { chance, clamp, damp, easeIn, easeInOut, easeOut, easeOutBack, mix, smooth } from "./math"
import type { Act, Label, Moment } from "./opening"
import type { Prints } from "./prints"

/*
 * The player. A part for every group of skills comes in and hangs in its place while the page names
 * it. Then they close up, the disc spins, and the laser underneath splits into colours on the wall.
 * The lid opens, and the disc leaves for wherever the project discs come from.
 */

/** How high each part is when it hangs by itself, and when the player is whole. From the top down. */
const APART = [1.92, 1.22, 0.52, -0.22, -0.92, -1.66]
const WHOLE = [0.3, 0.16, 0.03, 0, -0.1, -0.36]
const R = 1.62

/** Plain hard plastic or metal. */
const moulded = (colour: string, shine: number, rough = 0.14) =>
  make(
    /* glsl */ `
uniform vec3 uColour;
uniform float uShine;
void main() {
  vec3 n = normalize(vNormal);
  vec3 v = normalize(cameraPosition - vPos);
  vec3 h = reflect(-v, n);
  vec3 c = uColour * shade(n, vPos) * (1. - uShine * .7)
    + studio(h, ${rough.toFixed(2)}) * mix(vec3(fresnel(dot(n, v), .04) * .8), uColour, uShine)
    + glint(h, vPos, 50.) * mix(.1, .5, uShine);
  gl_FragColor = vec4(display(c), 1.);
}`,
    { uColour: { value: new THREE.Color(colour) }, uShine: { value: shine } },
  )

/** The memory: a dark board with metal tracks running round it. */
const board = () =>
  make(/* glsl */ `
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 n = normalize(vNormal);
  vec3 v = normalize(cameraPosition - vPos);
  vec3 h = reflect(-v, n);
  vec3 c = vec3(.012, .017, .024) * shade(n, vPos) + studio(h, .14) * fresnel(dot(n, v), .04) * .7;
  if (vLocalNormal.y > .5) {
    float r = length(vLocal.xz) * 15.;
    float a = atan(vLocal.z, vLocal.x) / 6.2831853 + .5;
    float ring = floor(r);
    float part = floor(a * 18.);
    float on = step(.42, hash(vec2(ring, part)));
    float aa = fwidth(r) * .8;
    float line = (1. - smoothstep(.12, .12 + aa, abs(fract(r) - .5))) * on;
    // Here and there a track steps over to the next.
    float across = abs(fract(a * 18.) - .5) * r * 6.2831853 / 18.;
    line = max(line, (1. - smoothstep(.1, .1 + aa, across)) * step(.72, hash(vec2(part, ring + 7.))) * step(2., r));
    vec3 metal = studio(h, .14) * vec3(.85, .7, .46) + vec3(.2, .15, .08) * shade(n, vPos) + glint(h, vPos, 30.) * vec3(.7, .6, .4);
    c = mix(c, metal, line * smoothstep(5., 7., r));
  }
  gl_FragColor = vec4(display(c), 1.);
}`)

/** Light that has been through the grooves: two wings of colour on the wall, from one point. */
const wings = () =>
  make(
    /* glsl */ `
uniform float uShow, uSway;
void main() {
  vec2 q = vLocal.xy;
  float r = length(q);
  float side = q.x < 0. ? -1. : 1.;
  // From the horizontal, upwards.
  float a = atan(q.y, abs(q.x));
  vec3 c = vec3(0.);
  float strength = 0.;
  for (int k = 0; k < 2; k++) {
    float order = float(k);
    float from = .2 + order * .52 + uSway * side * .1;
    float wide = .34 + order * .12;
    float t = (a - from) / wide;
    float in1 = smoothstep(-.12, .12, t) * (1. - smoothstep(.88, 1.12, t));
    vec3 split = textureLod(uSpectrum, vec2(mix(668., 412., clamp(t, 0., 1.)) / 3400., .5), 0.).rgb;
    split /= max(max(split.r, split.g), max(split.b, .05));
    float rays = .82 + .18 * sin(a * 160. + sin(uTime * .8 + order) * 3.) * smoothstep(.4, 2.5, r);
    float b = in1 * (1. - order * .4) * rays;
    c += split * b;
    strength += b;
  }
  c /= max(strength, .001);
  float reach = 7.5 * uShow;
  // Not so strong behind the menu.
  float fade = mix(.2, 1., smoothstep(30., 140., place().y)) * smoothstep(.15, .8, r) * exp(-r * .24) * (1. - smoothstep(reach * .6, reach + .01, r)) * uShow;
  // On a light wall, colour only shows if it takes some of the white away.
  float a1 = clamp(strength * fade * 1.5, 0., .92);
  gl_FragColor = vec4(display(c) * a1 * mix(1., .8, dusk), a1 * mix(1., .3, dusk));
}`,
    { uShow: { value: 0 }, uSway: { value: 0 } },
    { ...clear, depthWrite: false, depthTest: false },
  )

const cylinder = (r: number, high: number, n = 96) => new THREE.CylinderGeometry(r, r, high, n)
/** Turned on a lathe from its outline, with sharp corners. */
const lathe = (outline: [number, number][]) => {
  const g = new THREE.LatheGeometry(outline.map(([x, y]) => new THREE.Vector2(x, y)), 112).toNonIndexed()
  // Smooth round, but flat from one point of the outline to the next.
  const { position, normal } = g.attributes
  const [a, b, c, ab, ac] = Array.from({ length: 5 }, () => new THREE.Vector3())
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i)
    b.fromBufferAttribute(position, i + 1)
    c.fromBufferAttribute(position, i + 2)
    const face = ab.subVectors(b, a).cross(ac.subVectors(c, a)).normalize()
    const [rise, out] = [face.y, Math.hypot(face.x, face.z)]
    const way = Math.sign(face.x * (a.x + b.x + c.x) + face.z * (a.z + b.z + c.z)) || 1
    for (const [k, p] of [a, b, c].entries()) {
      const r = Math.hypot(p.x, p.z) || 1
      normal.setXYZ(i + k, (p.x / r) * out * way, rise, (p.z / r) * out * way)
    }
  }
  return g
}

const v = new THREE.Vector3()

export class Player implements Act {
  readonly group = new THREE.Group()
  readonly labels: Label[] = parts.map(() => ({ show: 0, x: 0, y: 0 }))
  part = { title: true, fall: 0, crumbled: -1e3, dark: false, calm: false }
  night = false
  private body = new THREE.Group()
  private parts: THREE.Group[]
  private lid = new THREE.Group()
  private disc: THREE.Mesh
  private lens: THREE.ShaderMaterial
  private wings: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  /** How far round the visitor has turned it, and how fast it still is. */
  private round = 0
  private speed = 0
  private spin = 0
  /** The shadow under it: how high, how big and how dark. */
  private floor = new THREE.Vector3()

  constructor(prints: Prints) {
    const black = moulded("#0b0c0f", 0)
    const steel = moulded("#c3c9d2", 1)
    const dull = moulded("#8b929d", 1, 0.5)
    const lens = (this.lens = make(
      /* glsl */ `
uniform float uOn;
void main() {
  vec3 n = normalize(vNormal);
  vec3 v = normalize(cameraPosition - vPos);
  float f = max(dot(n, v), 0.);
  vec3 c = vec3(.34, .02, .012) * shade(n, vPos) + studio(reflect(-v, n), .04) * .3 + vec3(1.6, .1, .05) * uOn * (.4 + f * f);
  gl_FragColor = vec4(display(c), 1.);
}`,
      { uOn: { value: 0 } },
    ))
    const put = (to: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
      const mesh = new THREE.Mesh(g, m)
      mesh.position.set(x, y, z)
      to.add(mesh)
      return mesh
    }
    const all = (this.parts = parts.map(() => new THREE.Group()))
    const [lid, tray, laser, motor, memory, housing] = all

    // The lid is hinged at the back.
    this.lid.position.z = -R
    lid.add(this.lid)
    const pane = put(this.lid, cylinder(R * 0.985, 0.03), glass(), 0, 0, R)
    pane.renderOrder = 6
    put(this.lid, lathe([[R * 0.95, 0.03], [R, 0.015], [R, -0.05], [R * 0.95, -0.05], [R * 0.95, 0.03]]), steel, 0, 0, R)
    put(this.lid, lathe([[0, 0.05], [0.2, 0.05], [0.24, 0.02], [0.24, -0.02]]), steel, 0, 0, R)

    // The disc lies with its metal up.
    this.disc = put(tray, discGeometry(), disc(prints.of("label/0")))
    this.disc.scale.setScalar(R * 0.86)
    this.disc.renderOrder = 4

    // The laser: a sledge on two rails.
    for (const z of [-0.2, 0.2]) put(laser, cylinder(0.022, R * 1.2, 16).rotateZ(Math.PI / 2), steel, 0.35, -0.03, z)
    put(laser, new RoundedBoxGeometry(0.56, 0.13, 0.62, 3, 0.03), black, 0.66)
    put(laser, cylinder(0.15, 0.07, 40), steel, 0.66, 0.08)
    put(laser, new THREE.SphereGeometry(0.115, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.5, 1), lens, 0.66, 0.112)

    put(motor, lathe([[0, 0.2], [0.16, 0.2], [0.2, 0.17], [0.2, 0.06], [0.44, 0.06], [0.48, 0.02], [0.48, -0.17], [0.44, -0.2], [0, -0.2]]), steel)
    put(motor, cylinder(0.485, 0.05), black, 0, -0.07)
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5
      put(motor, cylinder(0.05, 0.05, 20), dull, Math.cos(a) * 0.33, 0.07, Math.sin(a) * 0.33)
    }

    put(memory, cylinder(R * 0.88, 0.05), board())
    // Chips, in the rings that the tracks leave for them.
    for (let i = 0; i < 15; i++) {
      const a = i * 2.39996 + 0.3
      const r = 0.68 + chance(i + 3) * 0.6
      const big = i % 5 === 0
      const chip = put(memory, new RoundedBoxGeometry(big ? 0.42 : 0.14 + chance(i) * 0.16, 0.07, big ? 0.3 : 0.13, 2, 0.012), i % 4 === 2 ? dull : black, Math.cos(a) * r, 0.055, Math.sin(a) * r)
      chip.rotation.y = -a
    }

    put(housing, lathe([[0, 0.02], [R * 0.9, 0.02], [R * 0.92, 0.2], [R * 0.97, 0.22], [R * 1.03, 0.17], [R * 1.05, 0.08], [R * 1.05, -0.12], [R * 1.01, -0.2], [0, -0.22]]), black)
    put(housing, lathe([[R * 1.052, 0.03], [R * 1.066, 0.015], [R * 1.066, -0.035], [R * 1.052, -0.05]]), steel)
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 2 + (i - 1.5) * 0.17
      const key = put(housing, new RoundedBoxGeometry(0.2, 0.09, 0.07, 3, 0.03), i === 1 ? steel : dull, Math.cos(a) * R * 1.06, -0.1, Math.sin(a) * R * 1.06)
      key.rotation.y = Math.PI / 2 - a
    }

    this.body.add(...all)
    this.wings = new THREE.Mesh(new THREE.PlaneGeometry(26, 14), wings())
    this.wings.renderOrder = -50
    this.wings.position.z = -2.4
    this.group.add(this.wings, this.body)
  }

  drag(px: number, dt: number) {
    this.round += px * 0.008
    this.speed = clamp((px * 0.008) / Math.max(dt, 0.004), -9, 9)
  }

  shadows(s: Shadows) {
    const { x: y, y: size, z: dark } = this.floor
    s.floor(0, y, 0.1, R * size * 1.35, R * size * 1.5, 0.4 * dark)
  }

  update({ p, dt, view, lamp, time, camera }: Moment) {
    const { part, labels, body } = this
    const share = ([from, to]: readonly [number, number]) => clamp((p - from) / (to - from))
    part.title = p < 0.5
    part.fall = p < 0.5 ? smooth(...PLAYER.fall, p) : 1 - smooth(RISE, 1, p)

    this.speed *= Math.exp(-2.6 * dt)
    this.round += this.speed * dt
    const close = share(PLAYER.close)
    const play = share(PLAYER.play)
    const open = share(PLAYER.open)
    const leave = share(PLAYER.leave)
    this.spin += dt * (0.35 + 15 * smooth(0, 1, play))

    /** A label is this wide, and this far from the edge of the player. */
    const wide = Math.min(view.w * 0.24, 420)
    const line = view.w * 0.032 + 14
    const scale = view.tall ? Math.min(0.62, (view.half * 0.86) / R) : Math.min(0.93, ((view.w / 2 - wide - line - 24) / view.unit - 0.31) / R)
    const middle = view.tall ? 0.5 : -0.14
    // It sinks through the floor once the disc has gone.
    body.position.set(0, middle - easeIn(clamp((leave - 0.06) / 0.42)) * 7.5, 0)
    body.scale.setScalar(scale)
    // Tipped towards the reader however far round it is.
    turn(body.quaternion, 0.4 + lamp.y * 0.07 + close * 0.14, 0, -lamp.x * 0.05)
    body.quaternion.multiply(turn(rolled, 0, this.round + lamp.x * 0.22 + time * 0.1 + easeInOut(close) * Math.PI * 2, 0))

    this.parts.forEach((g, i) => {
      // Built from the bottom, so each has something to stand over.
      const turnOf = this.parts.length - 1 - i
      const start = PLAYER.first + turnOf * PLAYER.every
      const here = clamp((p - start) / PLAYER.takes)
      const come = easeOut(here)
      // The lowest is home first, and each lands on the one below it.
      const shut = clamp((close * 1.5 - turnOf * 0.09) / 1.02)
      const y = mix(APART[i], WHOLE[i], shut < 1 ? easeInOut(shut) : 1)
      g.visible = here > 0
      const from = i % 2 ? -1 : 1
      g.position.set(from * (1 - come) * (view.half / scale + 3), y + (1 - come) * 1.4 + Math.sin(time * 1.1 + i * 1.3) * 0.035 * (1 - close), (1 - come) * 2.5)
      g.rotation.set((1 - come) * 1.3, (1 - come) * from * 3.4, (1 - come) * from * -0.7)
      g.scale.setScalar(mix(0.7, 1, easeOutBack(clamp(here * 1.2), 1.1)))

      // Its label stands at the end of a line from its edge, or alone at the bottom of a narrow screen.
      const label = labels[i]
      const next = start + PLAYER.every
      const last = turnOf === this.parts.length - 1
      const away = 1 - smooth(PLAYER.close[0] - 0.05, PLAYER.close[0], p)
      label.show = view.tall
        ? Math.min(smooth(start + 0.018, start + 0.034, p), last ? away : 1 - smooth(next, next + 0.016, p))
        : Math.min(smooth(start + PLAYER.takes * 0.6, start + PLAYER.takes, p), away)
      if (view.tall || !label.show) label.x = label.y = 0
      else {
        v.set(0, body.position.y + g.position.y * Math.cos(0.4) * scale, 0).project(camera)
        const edge = (R * scale + 0.31) * view.unit + line
        label.x = view.w / 2 + (i % 2 ? -edge - wide : edge) + (i % 2 ? -1 : 1) * 24 * (1 - label.show)
        label.y = ((1 - v.y) / 2) * view.h - 18
      }
    })

    // The metal is on its underside, so it lies on its face.
    const go = easeIn(leave)
    const { disc } = this
    disc.rotation.set(Math.PI / 2, 0, this.spin)
    disc.position.set(0, 0, 0)
    if (leave > 0) {
      // Up out of the player and off into the distance, facing the reader. All of this undoes the turn of the body.
      const home = this.parts[1]
      body.updateMatrixWorld(true)
      const up = smooth(0, 0.32, leave)
      v.set(0, middle + mix(0, 0.9, up) - go * 0.5, 0).lerp(FAR, go ** 1.6)
      home.worldToLocal(v)
      disc.position.lerpVectors(ZERO, v, smooth(0, 0.2, leave))
      home.getWorldQuaternion(away).invert()
      away.multiply(turn(face, -0.5 * (1 - up) - 0.35, Math.PI, 0))
      away.multiply(turn(rolled, 0, 0, this.spin))
      disc.quaternion.slerp(away, up)
    }
    disc.visible = leave < 1 && this.parts[1].visible

    this.floor.set(body.position.y + mix(APART[5], WHOLE[5], close) * scale - 0.25, scale, smooth(0.4, 1, share([PLAYER.first, PLAYER.first + PLAYER.takes])) * (1 - smooth(0, 0.3, leave)))
    this.lid.rotation.x = -easeInOut(open) * 1.75
    const glow = play * (1 - smooth(0, 0.5, leave))
    this.lens.uniforms.uOn.value = Math.max(glow, smooth(PLAYER.close[0], PLAYER.close[1], p) * 0.5)
    this.wings.visible = glow > 0
    this.wings.position.y = middle + 0.2
    this.wings.material.uniforms.uShow.value = easeOut(glow)
    this.wings.material.uniforms.uSway.value = damp(this.wings.material.uniforms.uSway.value, lamp.x, 5, dt)
  }
}
const ZERO = new THREE.Vector3()
const FAR = new THREE.Vector3(0, 0, -78)
const away = new THREE.Quaternion()
const face = new THREE.Quaternion()
const rolled = new THREE.Quaternion()
