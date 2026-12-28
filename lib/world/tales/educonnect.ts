import * as THREE from "three"
import { chance, mix } from "../math"
import { block, ease, Many, part, pop, rgb, Sign, Stage, type Beat, type Tale } from "./set"

/*
 * EduConnect. A school whose windows are the timetable: six days across, five lessons down, a colour
 * for each subject. The clock on its tower shows the visitor's own time.
 */

const COLS = 6
const ROWS = 5
const ROOMS = COLS * ROWS
const SUBJECTS = ["#ff8566", "#ffc53d", "#3fb68b", "#7a6cf0", "#ff9ec4"].map(rgb)
const subject = (i: number) => (Math.floor(i / COLS) * 2 + (i % COLS)) % SUBJECTS.length
const NAVY = rgb("#17274e")
/** The roof with the lights off, when the wall behind it is navy too. */
const SLATE = "vec3(.07, .17, .55)"
const STONE = rgb("#eef2fa")
const [WIDE, HIGH] = [0.98, 0.62]
const inWall = (i: number) => ({ x: ((i % COLS) - (COLS - 1) / 2) * WIDE, y: 1.0 + (ROWS - 1 - Math.floor(i / COLS)) * HIGH, z: 0.36 })

/** Where each subject's rooms and people gather on the lawn. */
const GROUPS = [-3.5, -1.8, 0, 1.8, 3.5].map((x, i) => ({ x, z: 2.2 + 0.75 * Math.cos((i - 2) * 0.75) }))
const rank = Array.from({ length: ROOMS }, (_, i) => Array.from({ length: i }, (_, j) => j).filter((j) => subject(j) === subject(i)).length)

const PEOPLE = 70
const yard = Array.from({ length: PEOPLE }, (_, i) => ({ x: (chance(i) - 0.5) * 8.6, z: 1.35 + chance(i + 99) * 2.7, group: i % 5, k: Math.floor(i / 5) }))

/** A folded dart, nose along +z. */
function dart() {
  const [nose, tail, left, right, keel] = [
    [0, 0, 0.55],
    [0, 0.02, -0.4],
    [-0.36, 0.09, -0.42],
    [0.36, 0.09, -0.42],
    [0, -0.17, -0.4],
  ]
  const corners = [nose, tail, left, nose, right, tail, nose, tail, keel].flat()
  const g = new THREE.BufferGeometry()
  g.setAttribute("position", new THREE.Float32BufferAttribute(corners, 3))
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(18), 2))
  g.computeVertexNormals()
  return g
}

const [here, next] = [new THREE.Vector3(), new THREE.Vector3()]
const UP = new THREE.Vector3(0, 1, 0)
const m = new THREE.Matrix4()
const q = new THREE.Quaternion()

export default class EduConnect implements Tale {
  readonly set = new Stage(7)
  readonly shots = [
    { look: [0, 2.6, 0.6], yaw: 0.42, tip: 0.2, wide: 6.3, high: 4.2 },
    { look: [0, 2.7, 0.6], yaw: -0.2, tip: 0.17, wide: 5.8, high: 3.95 },
    { look: [0, 2.2, 1.2], yaw: 0.12, tip: 0.5, wide: 5.7, high: 4.4 },
    { look: [0, 2.6, 0.6], yaw: 0.3, tip: 0.16, wide: 5.8, high: 3.95 },
  ] as const
  private rooms: Many
  private people: Many
  private planes: Many
  private flag: THREE.Mesh
  private u = { uHands: { value: new THREE.Vector3() }, uWave: { value: 0 } }
  private slip: Sign
  private path = new THREE.CatmullRomCurve3(
    [
      [0.2, 4.3, 0.5],
      [2.2, 5.0, 1.8],
      [3.4, 3.4, 3.4],
      [1.0, 2.3, 4.4],
      [-1.6, 3.2, 4.0],
      [-0.6, 3.7, 2.8],
    ].map((p) => new THREE.Vector3(...p)),
  )

  constructor() {
    const { set, u } = this
    set.ground(-0.3)
    const box = block()
    const still = new Many(set, box, 64, { round: 0.03, paint: `shine = .35; colour = mix(colour, ${SLATE}, dusk * (1. - smoothstep(.02, .06, max(colour.r, colour.g))));` })
    let n = 0
    const put = (x: number, y: number, z: number, w: number, h: number, d: number, tint: THREE.Color, glow = 0) => still.place(n, x, y, z).size(n, w, h, d).tint(n++, tint, glow)
    // The lawn and the path to the door.
    put(0, -0.15, 1.35, 9.8, 0.3, 6, rgb("#7cc88b"))
    put(0, 0.005, 2.5, 1.0, 0.02, 3.6, rgb("#f3e6c8"))
    // A back wall, and shelves and posts in front of it that the rooms stand in.
    put(0, 1.95, -0.22, COLS * WIDE + 0.3, 3.9, 0.6, STONE)
    for (let r = 0; r <= ROWS; r++) put(0, 0.69 + r * HIGH, 0.36, COLS * WIDE + 0.3, 0.1, 0.62, STONE)
    for (let c = 0; c <= COLS; c++) put((c - COLS / 2) * WIDE, 2.24, 0.36, 0.1, 3.16, 0.62, STONE)
    put(0, 0.32, 0.2, COLS * WIDE + 0.3, 0.64, 0.86, rgb("#c9d6ee"))
    put(0, 3.92, 0.1, COLS * WIDE + 0.62, 0.16, 1.3, NAVY)
    // The door, the office, and the tower with its clock.
    put(0, 0.3, 0.64, 0.76, 0.6, 0.08, NAVY)
    put(-2.1, 0.34, 0.63, 1.1, 0.34, 0.05, rgb("#ffe9ad"), 0.55)
    put(2.1, 0.34, 0.63, 1.1, 0.34, 0.05, rgb("#8fb4ea"), 0.1)
    put(0, 4.65, 0.1, 1.36, 1.4, 1.1, STONE)
    put(0, 5.38, 0.1, 1.56, 0.1, 1.3, NAVY)
    put(0, 6.25, 0.1, 0.05, 1.0, 0.05, NAVY)
    while (n < 64) still.hide(n++)
    still.flush()
    const roof = set.mesh(new THREE.ConeGeometry(1.02, 0.7, 4).rotateY(Math.PI / 4), { paint: `colour = mix(vec3(.012, .03, .11), ${SLATE}, dusk); shine = .6;` })
    roof.position.set(0, 5.77, 0.1)
    roof.scale.set(1, 1, 0.82)

    const clock = set.mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.06, 48).rotateX(Math.PI / 2), {
      uniforms: u,
      tools: /* glsl */ `
uniform vec3 uHands;
float hand(vec2 p, float turn, float from, float to, float thick) {
  vec2 d = vec2(sin(turn), cos(turn));
  float along = clamp(dot(p, d), from, to);
  return smoothstep(.006, -.006, length(p - d * along) - thick);
}`,
      paint: /* glsl */ `
  colour = vec3(.012, .03, .11);
  if (vFace.z > .5) {
    vec2 p = vLocal.xy;
    float r = length(p);
    float a = atan(p.x, p.y) / 6.28318 * 12.;
    float tick = smoothstep(.13, .09, abs(fract(a + .5) - .5)) * step(.4, r) * step(r, .465);
    vec3 ink = vec3(.012, .03, .11);
    vec3 c = mix(vec3(.96, .97, 1.), ink, max(tick, step(.485, r)));
    c = mix(c, ink, max(hand(p, uHands.x, -.05, .24, .024), hand(p, uHands.y, -.06, .37, .016)));
    c = mix(c, vec3(1., .2, .1), max(hand(p, uHands.z, -.09, .4, .006), smoothstep(.034, .028, r)));
    colour = c;
    glow = c * .3;
  }`,
    })
    clock.position.set(0, 4.68, 0.68)

    this.flag = set.mesh(new THREE.PlaneGeometry(0.9, 0.5, 16, 1).translate(0.45, 0, 0), {
      head: "uniform float uTime;",
      move: "float sway = sin(p.x * 6. - uTime * 4.) * .09 * p.x; p.z += sway; n = normalize(vec3(-cos(p.x * 6. - uTime * 4.) * .5 * p.x, 0., 1.));",
      paint: "colour = vec3(1., .23, .13); shine = .3;",
      options: { side: THREE.DoubleSide },
    })
    this.flag.position.set(0.03, 6.47, 0.1)

    this.rooms = new Many(set, box, ROOMS, {
      round: 0.04,
      paint: /* glsl */ `
  shine = .5;
  glow = vec3(0.);
  if (vFace.z > .5) {
    vec2 p = vLocal.xy / vSize.xy;
    vec2 f = abs(p);
    float pane = step(f.x, .42) * step(f.y, .38) * step(.02, f.x) ;
    // Rows of heads at their desks.
    vec2 d = vec2(fract(p.x * 5.) - .5, (p.y + .2) * 2.6);
    float heads = smoothstep(.02, -.02, length(d * vec2(1., 1.)) - .24) + step(p.y, -.24);
    vec3 inside = mix(vTint.rgb * 1.15, vTint.rgb * .3, clamp(heads, 0., 1.));
    vec3 off = mix(vec3(.2, .33, .58), vTint.rgb, .3);
    vec3 c = mix(off, inside, vTint.a);
    colour = mix(vTint.rgb * .8, c, pane);
    glow = c * pane * mix(.1, .7, vTint.a);
  }`,
    })
    this.people = new Many(set, new THREE.CapsuleGeometry(0.5, 1, 4, 10), PEOPLE, { paint: "shine = .2; colour = mix(vTint.rgb, mix(vec3(.3, .15, .09), vec3(.8, .52, .36), vTint.a), smoothstep(.34, .36, vLocal.y / max(vSize.y, .001))); glow = vec3(0.);" })
    this.planes = new Many(set, dart(), ROOMS + 1, { paint: "shine = .4; glow = colour * .25;", options: { side: THREE.DoubleSide } })
    this.slip = new Sign(set, ["Leave request", "Approved"], { w: 1.7, h: 0.5, size: 88 })
  }

  update({ b, time }: Beat) {
    const { rooms, people, planes, u } = this
    const [one, two, three] = [part(0, b), part(1, b), part(2, b)]
    const now = new Date()
    const s = now.getSeconds() + now.getMilliseconds() / 1000
    const minutes = now.getMinutes() + s / 60
    u.uHands.value.set((((now.getHours() % 12) + minutes / 60) / 12) * Math.PI * 2, (minutes / 60) * Math.PI * 2, (s / 60) * Math.PI * 2)

    // One plane goes out, and there is one for every room.
    const fly = ease(one, 0, 0.44)
    const split = this.path.getPointAt(1, new THREE.Vector3())
    this.path.getPointAt(fly, here)
    this.path.getPointAt(Math.min(1, fly + 0.01), next)
    if (fly >= 1) next.copy(here).add(this.path.getTangentAt(1, new THREE.Vector3()))
    planes.place(0, here.x, here.y, here.z).face(0, q.setFromRotationMatrix(m.lookAt(next, here, UP)))
    if (one > 0.01 && one < 0.46) planes.size(0, Math.min(1, one * 12) * 1.25).tint(0, rgb("#ffffff"))
    else planes.hide(0)

    for (let i = 0; i < ROOMS; i++) {
      const home = inWall(i)
      const kind = subject(i)
      const start = 0.44 + chance(i) * 0.2
      const t = ease(one, start, start + 0.3)
      if (t > 0 && t < 1) {
        const at = (v: number, out: THREE.Vector3) => out.set(mix(split.x, home.x, v), mix(split.y, home.y, v) + Math.sin(v * Math.PI) * (chance(i + 5) - 0.2) * 1.5, mix(split.z, home.z + 0.3, v))
        at(t, here)
        at(Math.min(1.02, t + 0.03), next)
        planes.place(i + 1, here.x, here.y, here.z).size(i + 1, 0.78 * Math.min(1, (1 - t) * 5)).face(i + 1, q.setFromRotationMatrix(m.lookAt(next, here, UP))).tint(i + 1, SUBJECTS[kind].clone().lerp(rgb("#ffffff"), 0.6))
      } else planes.hide(i + 1)

      // Each room leaves the wall for the rest of its subject, and later goes back to its lesson.
      const g = GROUPS[kind]
      const k = rank[i]
      const wait = k * 0.04 + kind * 0.03
      const out = ease(two, 0.02 + wait, 0.44 + wait) * (1 - ease(three, wait * 0.4, 0.26 + wait * 0.4))
      const lift = Math.sin(out * Math.PI) * 0.9
      const spot = { x: g.x + ((k % 3) - 1) * 0.5, y: 0.2 + Math.floor(k / 3) * 0.4, z: g.z - 0.35 }
      rooms.place(i, mix(home.x, spot.x, out), mix(home.y, spot.y, out) + lift, mix(home.z, spot.z, out) + Math.sin(out * Math.PI) * 0.8)
      rooms.size(i, mix(WIDE - 0.13, 0.48, out), mix(HIGH - 0.12, 0.38, out), 0.5).turn(i, 0, Math.sin(out * Math.PI) * (kind - 2) * 0.5, 0)
      const told = ease(one, start + 0.26, start + 0.34)
      rooms.tint(i, SUBJECTS[kind], b < 0.2 ? (chance(i + Math.floor(time * 0.25 + chance(i) * 5)) > 0.55 ? 0.75 : 0.12) * (1 - told) + told : Math.max(told, 0.0))
    }
    planes.mesh.visible = one > 0 && one < 1
    planes.flush()
    rooms.flush()

    // Everyone in the yard finds their own group, and drifts off again.
    yard.forEach((p, i) => {
      const go = ease(two, 0.16 + chance(i) * 0.2, 0.62 + chance(i) * 0.3) * (1 - ease(three, chance(i) * 0.15, 0.4))
      const g = GROUPS[p.group]
      const a = (p.k / Math.ceil(PEOPLE / 5)) * Math.PI * 1.15 - 0.23
      const wx = p.x + Math.sin(time * 0.3 + i) * 0.22
      const wz = p.z + Math.cos(time * 0.24 + i * 2) * 0.16
      const x = mix(wx, g.x + Math.cos(a) * 0.66, go)
      const z = mix(wz, g.z + 0.16 + Math.sin(a) * 0.5, go)
      const walking = go > 0 && go < 1 ? 1 : 0.25
      const tall = 0.2 + chance(i + 3) * 0.07
      people.place(i, x, tall * 0.98 + Math.abs(Math.sin(time * 9 + i)) * 0.045 * walking, z).size(i, 0.13, tall, 0.13).tint(i, SUBJECTS[p.group], chance(i + 11))
    })
    people.flush()

    // A request goes from a window to the office, and comes back with an answer.
    const from = inWall(16)
    const ask = ease(three, 0.36, 0.56)
    const answer = ease(three, 0.68, 0.9)
    const t = ask - answer
    this.slip.say(three > 0.62 ? 1 : 0, rgb(three > 0.62 ? "#5fe0a0" : "#ffffff"))
    this.slip.show(pop(three, 0.28, 0.36), mix(from.x, -2.1, t), mix(from.y, 0.62, t) + Math.sin(t * Math.PI) * 0.5, mix(0.95, 1.15, t) + Math.sin(t * Math.PI) * 0.9)
  }
}
