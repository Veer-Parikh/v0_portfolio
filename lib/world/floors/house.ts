import * as THREE from "three"
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js"
import { chance, mix } from "../math"
import { block, Many, rgb, Stage, type Look } from "../tales/set"

/*
 * What every floor of the building is made with: rooms whose lights can be off, and the people in them.
 */

/** A room's size inside, and how far it is from one floor to the next. */
export const ROOM = { w: 5.4, h: 3.1, d: 2.8 } as const
export const PITCH = 3.55
export const STORIES = 6

/** What happens on a floor. `t` is how many seconds its lights have been on. */
export interface Floor {
  update(t: number, time: number): void
}
export type Making = new (set: House, tint: THREE.Color) => Floor

/** Where the spotlights on the ceiling's track are. */
export const SPOTS = { x: [-1.75, 0, 1.75], y: ROOM.h - 0.2, z: -0.72 } as const

/** Light from the lamps in the ceiling, for whatever is inside a room, and less of it in the corners. */
const INDOORS = /* glsl */ `
  {
    vec3 at = (uHome * vec4(vPos, 1.)).xyz;
    float story = clamp(-floor(at.y / ${PITCH.toFixed(3)}), 0., ${(STORIES - 1).toFixed(1)});
    float high = at.y + story * ${PITCH.toFixed(3)};
    float in_ = step(abs(at.x), ${(ROOM.w / 2 + 0.02).toFixed(3)}) * step(at.z, ${(ROOM.d / 2 + 0.04).toFixed(3)}) * step(-.02, high) * step(high, ${(ROOM.h + 0.02).toFixed(3)});
    float on = uLit[int(story)] * in_;
    vec3 up = mat3(uHome) * n / max(length(uHome[0].xyz), 1e-4);
    float lamps = 0.;
    for (int i = -1; i <= 1; i++) {
      vec3 to = vec3(float(i) * ${SPOTS.x[2].toFixed(2)}, ${SPOTS.y.toFixed(2)}, ${SPOTS.z.toFixed(2)}) - vec3(at.x, high, at.z);
      vec3 way = normalize(to);
      float far = dot(to, to);
      // A wide soft light, and in it the cone of the spot, which draws a bow on the wall.
      lamps += (.1 + .26 * max(dot(up, way), 0.)) / (1. + far * .16) + smoothstep(.76, .98, way.y) * (.06 + .8 * max(dot(up, way), 0.)) / (1. + far * .07);
    }
    // Every corner is a little darker, and so is whatever stands close to the floor.
    vec3 gap = max(vec3(${(ROOM.w / 2).toFixed(3)} - abs(at.x), min(high, ${ROOM.h.toFixed(3)} - high), at.z + ${(ROOM.d / 2).toFixed(3)}), 0.);
    vec3 close_ = exp(-gap * vec3(2.4, 3.6, 2.4)) * (1. - abs(up));
    float corner = mix(1., (1. - .42 * close_.x) * (1. - .5 * close_.y) * (1. - .42 * close_.z), in_);
    colour *= corner * mix(mix(1., .36, dusk), mix(mix(.86, .8, dusk), mix(.56, .24, dusk), 1. - on), in_);
    glow = glow * mix(1., mix(.08, 1., on), in_) + colour * vec3(1., .93, .82) * lamps * on * mix(.62, 1.15, dusk);
  }`

/** A stage whose things know which room they are in, and whether its lights are on. */
export class House extends Stage {
  constructor(reach: number) {
    // The sun is low enough to shine in under the ceilings.
    super(reach, 3.4, new THREE.Vector3(-0.44, 0.5, 0.75).normalize())
  }
  readonly lit = { value: new Float32Array(STORIES) }
  readonly home = { value: new THREE.Matrix4() }
  /** Where new things are put. */
  into: THREE.Object3D = this.floor

  mesh<G extends THREE.BufferGeometry>(g: G, look: Look = {}) {
    const mesh = super.mesh(g, {
      ...look,
      uniforms: { ...look.uniforms, uLit: this.lit, uHome: this.home },
      tools: `uniform float uLit[${STORIES}];\nuniform mat4 uHome;\n${look.tools ?? ""}`,
      paint: `${look.paint ?? ""}\n${INDOORS}`,
    })
    this.into.add(mesh)
    return mesh
  }
}

/** Plain boxes, put down one after another. */
export function boxes(set: Stage, count: number, round = 0.03) {
  const many = new Many(set, block(), count, { round, paint: "shine = .4;" })
  let n = 0
  return {
    many,
    /** Returns its number, to move it later. */
    put(x: number, y: number, z: number, w: number, h: number, d: number, tint: THREE.Color | string, glow = 0) {
      many.place(n, x, y, z).size(n, w, h, d).tint(n, typeof tint === "string" ? rgb(tint) : tint, glow)
      return n++
    },
    done() {
      while (n < count) many.hide(n++)
      many.flush()
    },
  }
}

type P = readonly [number, number, number]
/** Which part of a person a corner belongs to. */
const [LEGS, TOP, BARE, HEAD, CHAIR] = [0, 1, 2, 3, 4]
const part = (g: THREE.BufferGeometry, of: number) => {
  const uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, of, 0)
  return g
}
/** A limb from one joint to the next. */
function limb(of: number, a: P, b: P, thick: number) {
  const [from, to] = [new THREE.Vector3(...a), new THREE.Vector3(...b)]
  const way = to.clone().sub(from)
  const g = new THREE.CapsuleGeometry(thick, way.length(), 3, 8)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize()))
  return part(g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), of)
}
const ball = (of: number, at: P, size: P) => part(new THREE.SphereGeometry(1, 16, 12).scale(...size).translate(...at), of)
/**
 * A person one unit tall who looks along z, as they stand in an architect's model. Sitting down, the chair
 * comes with them.
 */
function figure(seated: boolean) {
  const down = seated ? -0.225 : 0
  const y = (v: number) => v + down
  const body = new THREE.LatheGeometry(
    [
      [0, 0.455],
      [0.07, 0.465],
      [0.082, 0.52],
      [0.076, 0.6],
      [0.098, 0.72],
      [0.103, 0.78],
      [0.075, 0.828],
      [0.034, 0.85],
      [0, 0.853],
    ].map(([r, h]) => new THREE.Vector2(r, y(h))),
    18,
  ).scale(1.12, 1, 0.68)
  const parts = [
    part(body, TOP),
    // A hood that is down.
    ball(TOP, [0, y(0.832), -0.038], [0.068, 0.036, 0.046]),
    limb(BARE, [0, y(0.83), 0], [0, y(0.88), 0.004], 0.028),
    ball(BARE, [0, y(0.926), 0.008], [0.056, 0.072, 0.063]),
    ball(HEAD, [0, y(0.941), -0.009], [0.063, 0.067, 0.066]),
  ]
  for (const s of [-1, 1]) {
    const elbow: P = seated ? [s * 0.14, y(0.645), 0.05] : [s * 0.146, 0.64, -0.018]
    const hand: P = seated ? [s * 0.062, y(0.625), 0.2] : [s * 0.128, 0.5, 0.05]
    parts.push(limb(TOP, [s * 0.105, y(0.79), 0], elbow, 0.031), limb(TOP, elbow, hand, 0.026), ball(BARE, hand, [0.024, 0.028, 0.026]))
    const hip: P = [s * 0.046, y(0.475), 0]
    const knee: P = seated ? [s * 0.056, 0.262, 0.2] : [s * 0.054, 0.26, 0.008]
    const foot: P = seated ? [s * 0.056, 0.03, 0.19] : [s * 0.06, 0.035, -0.004]
    parts.push(limb(LEGS, hip, knee, 0.044), limb(LEGS, knee, foot, 0.034), ball(LEGS, [foot[0], 0.018, foot[2] + 0.034], [0.03, 0.018, 0.058]))
  }
  if (seated) {
    parts.push(limb(CHAIR, [0, 0.02, -0.01], [0, 0.2, -0.01], 0.013), ball(CHAIR, [0, 0.012, -0.01], [0.1, 0.012, 0.1]), ball(CHAIR, [0, 0.215, 0.01], [0.115, 0.018, 0.115]))
  }
  return mergeGeometries(parts)
}
/** Clothes are the colour given. Skin, hair and trousers are different for everyone. */
const DRESS = /* glsl */ `
  float of_ = floor(vUv.x + .5);
  float who = vTint.a;
  vec3 skin = mix(vec3(.62, .33, .18), vec3(.24, .095, .045), fract(who * 5.3));
  vec3 hair = mix(vec3(.012, .009, .008), vec3(.07, .035, .018), step(.7, fract(who * 9.1)));
  vec3 legs = mix(vec3(.028, .034, .052), vec3(.22, .19, .15), step(.6, fract(who * 3.7)));
  colour = of_ < .5 ? legs : of_ < 1.5 ? vTint.rgb : of_ < 2.5 ? skin : of_ < 3.5 ? hair : vec3(.05);
  glow = vec3(0.);
  shine = of_ > 3.5 ? .7 : .22;`
const HOODIE = rgb("#1c1e25")

/** The people on a floor. The last one is Veer, with that floor's card round their neck. */
export class Folk {
  private up: Many | null
  private seated: Many | null
  private self: Many
  private card: Many
  private under: Many
  private seats: number
  readonly veer: number

  /** The first `seats` of the others are sitting. */
  constructor(set: Stage, others: number, strap: THREE.Color, seats = 0) {
    this.veer = others
    this.seats = seats
    this.seated = seats ? new Many(set, figure(true), seats, { paint: DRESS }) : null
    this.up = others > seats ? new Many(set, figure(false), others - seats, { paint: DRESS }) : null
    this.self = new Many(set, figure(false), 1, {
      uniforms: { uStrap: { value: strap } },
      tools: "uniform vec3 uStrap;",
      paint: `${DRESS}
  vec3 q = vLocal / vSize.y;
  float cord = smoothstep(.011, .006, abs(abs(q.x) - max(0., q.y - .665) * .33)) * step(.655, q.y) * step(q.y, .85) * step(0., q.z) * step(of_, 1.5) * step(.5, of_);
  colour = mix(colour, uStrap, cord);
  glow = uStrap * cord * .25;`,
    })
    this.card = new Many(set, block(), 1, { round: 0.008, paint: "shine = .5; colour = mix(colour, vec3(.9), step(.5, vFace.z) * step(vLocal.y / vSize.y, -.12) * step(-.36, vLocal.y / vSize.y) * step(abs(vLocal.x / vSize.x), .34));" })
    this.card.tint(0, strap, 0.3)
    // The soft shade under everyone's feet.
    this.under = new Many(set, new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), others + 1, {
      airy: true,
      paint: "colour = vec3(0.); glow = vec3(0.); shine = 0.; float r = length(vUv - .5) * 2.; alpha = .5 * (1. - smoothstep(0., 1., r));",
      options: { transparent: true, depthWrite: false },
    })
    this.under.mesh.renderOrder = 2
  }
  /** `face` is which way they look, `lean` how far they tip to the side, and `bow` how far forward. `ground` is what they stand on. */
  stand(i: number, x: number, y: number, z: number, tall: number, tint: THREE.Color, lean = 0, face = 0, bow = 0, ground = 0) {
    const [many, k] = i === this.veer ? [this.self, 0] : i < this.seats ? [this.seated!, i] : [this.up!, i - this.seats]
    turned.setFromEuler(tipped.set(bow, face, -lean, "YXZ"))
    many.place(k, x, y, z).size(k, tall).face(k, turned).tint(k, tint, i === this.veer ? 0.052 : chance(i + 3.7 + tint.r * 9))
    const near = Math.max(0, 1 - (y - ground) * 1.6)
    this.under.place(i, x, ground + 0.012, z + (i < this.seats ? Math.cos(face) * 0.08 * tall : 0)).size(i, tall * (i < this.seats ? 0.5 : 0.4) * near)
    if (i !== this.veer) return
    chest.set(0, 0.625, 0.083).multiplyScalar(tall).applyQuaternion(turned)
    this.card.place(0, x + chest.x, y + chest.y, z + chest.z).size(0, tall * 0.085, tall * 0.115, 0.014).face(0, turned)
  }
  veerAt(x: number, y: number, z: number, tall = 1.3, lean = 0, face = 0, ground = 0) {
    this.stand(this.veer, x, y, z, tall, HOODIE, lean, face, 0, ground)
  }
  flush() {
    for (const m of [this.up, this.seated, this.self, this.card, this.under]) m?.flush()
  }
}
const turned = new THREE.Quaternion()
const tipped = new THREE.Euler()
const chest = new THREE.Vector3()

/** What people wear: nothing louder than the room they are in. */
export const WEAR = ["#3b4a63", "#e9e4da", "#8c9a86", "#b86b4b", "#5d6470", "#d8b98a", "#2f3b3a", "#a9b4c2"].map(rgb)

/** Up and down once between two places: how high it is above the straight way. */
export const hop = (t: number, high: number) => 4 * t * (1 - t) * high
export const lerp3 = (a: readonly number[], b: readonly number[], t: number) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)] as const
