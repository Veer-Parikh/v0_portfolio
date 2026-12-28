import * as THREE from "three"
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js"
import type { View } from "../kit"
import { light, LIGHT } from "../light"
import { clear } from "../materials"
import { clamp, easeInOut, easeOutBack, mix } from "../math"

/*
 * What every project's world is built with: a stage with a sun that casts shadows, things to put on
 * it by the hundred, and a camera of its own.
 */

/** Where the camera looks, from which side and how steeply, and how much has to fit in the picture either way from there. */
export type Shot = { look: readonly [number, number, number]; yaw: number; tip: number; wide: number; high: number }
/** The part of the window kept for the world, in CSS pixels. */
export type Frame = { left: number; top: number; right: number; bottom: number }
/** Everything a world is told in a frame. */
export type Beat = {
  dt: number
  time: number
  /** How far the story has been scrolled: 0 is the first look, 3 the end of the third part. */
  b: number
  tall: boolean
  /** The pointer, from -1 to 1 each way, and whether it is really the visitor's. */
  lamp: THREE.Vector2
  hand: boolean
}
/** A project's own world. */
export interface Tale {
  readonly set: Stage
  /** One for the first look and one for the end of each part. */
  readonly shots: readonly Shot[]
  update(beat: Beat): void
  /** For a camera that does more than go from one of those to the next. */
  shot?(beat: Beat, out: Aim): void
}
/** The code of a world. Some have sums to do first, which rest every now and then. */
export type Telling = { default: new () => Tale; before?: () => Promise<void> }
/** How much of a part has played. The words come first, and the end of it is held. */
export const part = (i: number, b: number) => clamp((b - i - 0.1) / 0.76)
export const span = (v: number, from: number, to: number) => clamp((v - from) / (to - from))
export const ease = (v: number, from: number, to: number) => easeInOut(span(v, from, to))
export const rgb = (hex: string) => new THREE.Color(hex)

/** Let a frame or two go by in the middle of heavy work. */
export const rest = () => new Promise<void>((next) => setTimeout(next, 12))

const SUN = new THREE.Vector3(-0.42, 0.78, 0.46).normalize()
const SHADE = 1024

const VARY = /* glsl */ `
/* The last of these is which way this side of the thing faced before it was turned. */
varying vec3 vPos, vNormal, vLocal, vFace;
varying vec2 vUv;
`
const SHADING = /* glsl */ `
${LIGHT}
uniform mat4 uSun;
uniform highp sampler2DShadow uShade;
uniform float uSoft;
uniform vec3 SUN;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
/* How much of the sun gets here. */
float sunny(vec3 p, vec3 n) {
  vec3 q = (uSun * vec4(p + n * .035, 1.)).xyz * .5 + .5;
  if (min(q.x, q.y) < .004 || max(q.x, q.y) > .996 || q.z > 1.) return 1.;
  q.z -= .0012;
  float a = hash(gl_FragCoord.xy) * 6.2832;
  mat2 r = mat2(cos(a), sin(a), -sin(a), cos(a)) * (uSoft / ${SHADE}.);
  float s = texture(uShade, q);
  s += texture(uShade, vec3(q.xy + r * vec2(.9, .1), q.z));
  s += texture(uShade, vec3(q.xy + r * vec2(-.35, .8), q.z));
  s += texture(uShade, vec3(q.xy + r * vec2(-.6, -.55), q.z));
  s += texture(uShade, vec3(q.xy + r * vec2(.3, -.85), q.z));
  return s * .2;
}
/* Light on a matt surface. With the room's lights off there is little but the visitor's lamp. */
vec3 day(vec3 n, vec3 p, float s) {
  vec3 to = uLamp - p;
  float lamp = max(dot(n, normalize(to)), 0.);
  vec3 sky = mix(room * .55 + .05, vec3(.84), .5 + .5 * n.y);
  return (sky * mix(.62, 1., s) + max(dot(n, SUN), 0.) * s * .46) * mix(1., .34, dusk) + lamp * mix(.16, .62, dusk) / (1. + dot(to, to) * .006 * dusk);
}
`

type Uniforms = Record<string, THREE.IUniform>
export type Look = {
  /** GLSL for both programs: attributes, uniforms and functions of the vertex shader. */
  head?: string
  /** Shapes a corner, and then puts it in its place. Both work on `vec3 p` and `vec3 n`; `vLocal` is `p` in between. */
  move?: string
  place?: string
  /** GLSL before the fragment's main. */
  tools?: string
  /** Decides what it looks like: `colour`, `glow`, `shine`, `rough` and `alpha`. */
  paint?: string
  uniforms?: Uniforms
  options?: THREE.ShaderMaterialParameters
  /** Leaves no shadow. */
  airy?: boolean
}

export class Stage {
  readonly scene = new THREE.Scene()
  /** Everything stands on this. It is small while the world is still in its case. */
  readonly floor = new THREE.Group()
  readonly camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100)
  readonly lamp = { value: new THREE.Vector3() }
  /** Which way the camera looks from, for signs that turn to it. */
  yaw = 0
  tip = 0
  private casters = new THREE.Scene()
  private pairs: [THREE.Mesh, THREE.Mesh][] = []
  private sun = new THREE.OrthographicCamera()
  private shade = new THREE.WebGLRenderTarget(SHADE, SHADE)
  private toSun = new THREE.Matrix4()
  private uniforms: Uniforms
  /** How far from the middle there is anything to cast a shadow. */
  readonly reach: number

  private from: THREE.Vector3

  constructor(reach: number, soft = 2.6, from = SUN) {
    this.reach = reach
    this.from = from
    const depth = new THREE.DepthTexture(SHADE, SHADE)
    depth.compareFunction = THREE.LessEqualCompare
    depth.minFilter = depth.magFilter = THREE.LinearFilter
    this.shade.depthTexture = depth
    Object.assign(this.sun, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.1, far: reach * 6 })
    this.sun.updateProjectionMatrix()
    this.uniforms = { ...light, uLamp: this.lamp, uSun: { value: this.toSun }, uShade: { value: depth }, uSoft: { value: soft }, SUN: { value: from } }
    this.around(new THREE.Vector3())
    this.casters.matrixWorldAutoUpdate = false
    this.scene.add(this.floor)
  }

  /** Have the sun's shadows fall around this place. */
  around(at: THREE.Vector3) {
    this.sun.position.copy(this.from).multiplyScalar(this.reach * 3).add(at)
    this.sun.lookAt(at)
    this.sun.updateMatrixWorld()
    this.toSun.multiplyMatrices(this.sun.projectionMatrix, this.sun.matrixWorldInverse)
  }

  /** The ground of the room, which only shows where something keeps the sun off it. */
  ground(y = 0, wide = 60) {
    const mesh = this.mesh(new THREE.PlaneGeometry(wide, wide).rotateX(-Math.PI / 2), {
      airy: true,
      options: { blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor },
    })
    const m = mesh.material as THREE.ShaderMaterial
    m.fragmentShader = `${VARY}${SHADING}
void main() {
  look();
  float a = (1. - sunny(vPos, vec3(0., 1., 0.))) * mix(.46, .6, dusk);
  gl_FragColor = vec4(mix(vec3(1.), mix(room * .5, vec3(.12, .13, .2), .5), a), 1.);
}`
    mesh.position.y = y
    mesh.renderOrder = -10
    return mesh
  }

  mesh<G extends THREE.BufferGeometry>(g: G, { head = "", move = "", place = "", tools = "", paint = "", uniforms = {}, options = {}, airy }: Look = {}) {
    const vertexShader = /* glsl */ `
${VARY}
${head}
void main() {
  vec3 p = position;
  vec3 n = normal;
  vFace = normal;
  ${move}
  vLocal = p;
  ${place}
  vec4 w = modelMatrix * vec4(p, 1.);
  vPos = w.xyz;
  vNormal = mat3(modelMatrix) * n;
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * w;
}`
    const material = new THREE.ShaderMaterial({
      uniforms: { ...this.uniforms, ...uniforms },
      vertexShader,
      fragmentShader: /* glsl */ `
${VARY}
${SHADING}
${tools}
void main() {
  look();
  vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1. : -1.);
  vec3 v = normalize(cameraPosition - vPos);
  vec3 colour = vec3(.7), glow = vec3(0.);
  float shine = 1., rough = .14, alpha = 1.;
  {
  ${paint}
  }
  float s = sunny(vPos, n);
  vec3 h = reflect(-v, n);
  vec3 c = colour * day(n, vPos, s) + (studio(h, rough) * fresnel(dot(n, v), .04) * .75 * mix(.5, 1., s) + glint(h, vPos, 40.) * .07) * shine * mix(1., .6, dusk) + glow;
  gl_FragColor = vec4(display(c) * alpha, alpha);
}`,
      ...options,
      ...(options.transparent ? clear : {}),
    })
    const mesh = new THREE.Mesh(g, material)
    mesh.frustumCulled = false
    this.floor.add(mesh)
    if (!airy) {
      const twin = new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({ uniforms: material.uniforms, vertexShader, fragmentShader: "void main() { gl_FragColor = vec4(1.); }", side: options.side ?? THREE.FrontSide, colorWrite: false }),
      )
      twin.frustumCulled = false
      // It is wherever the thing itself is.
      twin.matrixAutoUpdate = false
      twin.matrixWorld = mesh.matrixWorld
      this.casters.add(twin)
      this.pairs.push([mesh, twin])
    }
    return mesh
  }

  /** Put the camera where all of this shot fits in the part of the window that is kept for it. */
  aim(shot: Aim, view: View, { left, top, right, bottom }: Frame) {
    const { camera } = this
    this.yaw = shot.yaw
    this.tip = shot.tip
    const aspect = view.w / view.h
    const [x, y] = [(left + right) / 2 / view.w, (top + bottom) / 2 / view.h]
    const [wide, high] = [((right - left) / view.w) * 0.96, ((bottom - top) / view.h) * 0.9]
    const tan = Math.tan((camera.fov * Math.PI) / 360)
    const away = Math.max(shot.wide / (tan * aspect * wide), shot.high / (tan * high)) * shot.near
    const flat = Math.cos(shot.tip) * away
    camera.position.set(shot.x + Math.sin(shot.yaw) * flat, shot.y + Math.sin(shot.tip) * away, shot.z + Math.cos(shot.yaw) * flat)
    camera.lookAt(shot.x, shot.y, shot.z)
    camera.aspect = aspect
    camera.near = away * 0.04
    camera.far = away * 5 + this.reach * 3
    camera.setViewOffset(view.w, view.h, (0.5 - x) * view.w, (0.5 - y) * view.h, view.w, view.h)
  }

  /**
   * Have everything compiled and drawn once where it cannot be seen, so nothing has to wait later.
   * Something else is moving meanwhile, so it is one thing at a time with a rest in between.
   */
  async prepare(renderer: THREE.WebGLRenderer) {
    // A few at a time: all at once would keep the graphics card from drawing anything else for a while.
    const jobs = this.pairs.map(([, twin]) => () => renderer.compileAsync(twin, this.sun, this.casters))
    this.floor.traverse((o) => void (o instanceof THREE.Mesh && jobs.push(() => renderer.compileAsync(o, this.camera, this.scene))))
    const work = async () => {
      for (let next = jobs.shift(); next; next = jobs.shift()) await next()
    }
    await Promise.all([work(), work(), work()])
    const tiny = new THREE.WebGLRenderTarget(8, 8)
    for (const [target, scene, camera] of [
      [this.shade, this.casters, this.sun],
      [tiny, this.scene, this.camera],
    ] as const) {
      const things: THREE.Object3D[] = []
      scene.traverse((o) => void (o instanceof THREE.Mesh && things.push(o)))
      for (const thing of things) {
        await rest()
        // A layer of its own for the moment, with the camera looking at nothing else.
        thing.layers.enable(1)
        camera.layers.set(1)
        const hidden: THREE.Object3D[] = []
        for (let o: THREE.Object3D | null = thing; o; o = o.parent)
          if (!o.visible) {
            o.visible = true
            hidden.push(o)
          }
        const before = renderer.getRenderTarget()
        renderer.setRenderTarget(target)
        renderer.render(scene, camera)
        renderer.setRenderTarget(before)
        for (const o of hidden) o.visible = false
        thing.layers.set(0)
        camera.layers.set(0)
      }
    }
    tiny.dispose()
  }

  /** `grown` is how much of the world is out of its case. */
  render(renderer: THREE.WebGLRenderer, grown: number) {
    if (grown <= 0) return
    this.floor.scale.setScalar(Math.max(0.001, grown))
    this.floor.rotation.y = (1 - grown) * -1.1
    this.scene.updateMatrixWorld()
    this.cast(renderer)
    renderer.autoClear = false
    renderer.clearDepth()
    renderer.render(this.scene, this.camera)
    renderer.autoClear = true
  }

  /** Draw what the sun sees, which is where it shines. Everything has to be in its place. */
  cast(renderer: THREE.WebGLRenderer) {
    for (const [mesh, twin] of this.pairs) {
      let on = true
      for (let o: THREE.Object3D | null = mesh; o && on; o = o.parent) on = o.visible
      twin.visible = on
    }
    renderer.setRenderTarget(this.shade)
    renderer.clear()
    renderer.render(this.casters, this.sun)
    renderer.setRenderTarget(null)
  }

  dispose() {
    for (const s of [this.scene, this.casters])
      s.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return
        o.geometry.dispose()
        ;(o.material as THREE.Material).dispose()
      })
    this.shade.dispose()
  }
}

/** The camera on its way from one shot to the next. */
export class Aim {
  x = 0
  y = 0
  z = 0
  yaw = 0
  tip = 0
  wide = 1
  high = 1
  /** Below 1 is closer than the shot asks for. */
  near = 1
  between(a: Shot, b: Shot, t: number) {
    this.x = mix(a.look[0], b.look[0], t)
    this.y = mix(a.look[1], b.look[1], t)
    this.z = mix(a.look[2], b.look[2], t)
    for (const k of ["yaw", "tip", "wide", "high"] as const) this[k] = mix(a[k], b[k], t)
    this.near = 1
    return this
  }
}

const euler = new THREE.Euler(0, 0, 0, "YXZ")
const q = new THREE.Quaternion()

/** A box whose edges stay equally round whatever it is stretched to. */
export const block = () => new RoundedBoxGeometry(1, 1, 1, 2, 0.1)

/** The same thing many times over, each with a place, size, turn and colour of its own. */
export class Many {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>
  private at: Float32Array
  private turns: Float32Array
  private sizes: Float32Array
  private tints: Float32Array
  private g = new THREE.InstancedBufferGeometry()
  readonly count: number

  /** Give `round` for a box: the radius of its edges. */
  constructor(set: Stage, shape: THREE.BufferGeometry, count: number, { round, ...look }: Look & { round?: number } = {}) {
    this.count = count
    this.g.index = shape.index
    for (const k of ["position", "normal", "uv"]) this.g.setAttribute(k, shape.attributes[k])
    const add = (name: string, size: number) => {
      const data = new Float32Array(count * size)
      this.g.setAttribute(name, new THREE.InstancedBufferAttribute(data, size).setUsage(THREE.DynamicDrawUsage))
      return data
    }
    this.at = add("aAt", 3)
    this.turns = add("aTurn", 4)
    this.sizes = add("aSize", 3)
    this.tints = add("aTint", 4)
    for (let i = 0; i < count; i++) this.turns[i * 4 + 3] = 1
    this.g.instanceCount = count
    this.mesh = set.mesh(this.g, {
      ...look,
      head: /* glsl */ `
attribute vec3 aAt, aSize;
attribute vec4 aTurn, aTint;
varying vec4 vTint;
varying vec3 vSize;
vec3 turned(vec3 a) { return a + 2. * cross(aTurn.xyz, cross(aTurn.xyz, a) + aTurn.w * a); }
${round === undefined ? "" : "uniform float uRound;"}
${look.head ?? ""}`,
      uniforms: { ...look.uniforms, uRound: { value: round } },
      move: /* glsl */ `
  vTint = aTint;
  vSize = aSize;
  ${round === undefined ? "p *= aSize; n = normalize(n / max(aSize, vec3(1e-4)));" : `float r = min(uRound, min(aSize.x, min(aSize.y, aSize.z)) * .5); p = sign(p) * (aSize * .5 - r) + n * r;`}
  ${look.move ?? ""}`,
      place: "p = turned(p) + aAt; n = turned(n);",
      tools: `varying vec4 vTint;\nvarying vec3 vSize;\n${look.tools ?? ""}`,
      paint: `colour = vTint.rgb; glow = vTint.rgb * vTint.a;\n${look.paint ?? ""}`,
    })
  }

  place(i: number, x: number, y: number, z: number) {
    this.at[i * 3] = x
    this.at[i * 3 + 1] = y
    this.at[i * 3 + 2] = z
    return this
  }
  size(i: number, x: number, y = x, z = x) {
    this.sizes[i * 3] = x
    this.sizes[i * 3 + 1] = y
    this.sizes[i * 3 + 2] = z
    return this
  }
  turn(i: number, x: number, y: number, z: number) {
    return this.face(i, q.setFromEuler(euler.set(x, y, z)))
  }
  face(i: number, { x, y, z, w }: THREE.Quaternion) {
    this.turns.set([x, y, z, w], i * 4)
    return this
  }
  tint(i: number, { r, g, b }: THREE.Color, glow = 0) {
    this.tints[i * 4] = r
    this.tints[i * 4 + 1] = g
    this.tints[i * 4 + 2] = b
    this.tints[i * 4 + 3] = glow
    return this
  }
  hide(i: number) {
    return this.size(i, 0)
  }
  /** Send what has changed to the graphics card. */
  flush() {
    for (const k of ["aAt", "aTurn", "aSize", "aTint"]) this.g.attributes[k].needsUpdate = true
  }
}

const X = new THREE.Vector3(1, 0, 0)
const [from, to] = [new THREE.Vector3(), new THREE.Vector3()]
export type Spot = readonly [number, number, number]
/** A thread from one place to another, drawn with some of these. `grown` is how much of it is there. */
export function strand(many: Many, first: number, count: number, a: Spot, b: Spot, lift: number, grown: number, thick: number, tint: THREE.Color, glow = 0) {
  const at = (t: number, out: THREE.Vector3) => out.set(mix(a[0], b[0], t), mix(a[1], b[1], t) + 4 * t * (1 - t) * lift, mix(a[2], b[2], t))
  for (let i = 0; i < count; i++) {
    const [t0, t1] = [i / count, Math.min((i + 1) / count, grown)]
    if (t1 <= t0) {
      many.hide(first + i)
      continue
    }
    at(t0, from)
    at(t1, to)
    const long = from.distanceTo(to)
    many.place(first + i, (from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2)
    many.size(first + i, long + thick * 0.6, thick, thick).face(first + i, q.setFromUnitVectors(X, to.sub(from).normalize())).tint(first + i, tint, glow)
  }
}

/** A small board with a word or two on it, that turns to whoever is looking. */
export class Sign {
  readonly mesh: THREE.Mesh
  private maps: THREE.Texture[]
  private u: { uMap: THREE.IUniform; uPaper: THREE.IUniform; uInk: THREE.IUniform }
  private set: Stage
  constructor(set: Stage, says: string[], { w = 1.5, h = 0.5, paper = "#ffffff", ink = "#17191e", size = 84 } = {}) {
    this.set = set
    this.maps = says.map((text) => words(text, { size, wide: 512, high: Math.round((512 * h) / w) }))
    this.u = { uMap: { value: this.maps[0] }, uPaper: { value: rgb(paper) }, uInk: { value: rgb(ink) } }
    this.mesh = set.mesh(new RoundedBoxGeometry(w, h, 0.07, 3, 0.035), {
      uniforms: this.u,
      tools: "uniform sampler2D uMap;\nuniform vec3 uPaper, uInk;",
      paint: /* glsl */ `
  float word = vFace.z > .9 ? texture2D(uMap, vLocal.xy / vec2(${w.toFixed(3)}, ${h.toFixed(3)}) + .5).r : 0.;
  colour = mix(uPaper, uInk, word);
  // It can be read with the lights off as well.
  glow = colour * mix(.18, .55, dusk);
  shine = .4;`,
    })
    this.mesh.visible = false
  }
  /** Which of its words it says, on what colour. */
  say(i: number, paper?: THREE.Color) {
    this.u.uMap.value = this.maps[i]
    if (paper) this.u.uPaper.value.copy(paper)
  }
  /** `size` springs from 0 to 1 as it comes up. */
  show(size: number, x: number, y: number, z: number) {
    this.mesh.visible = size > 0.01
    this.mesh.position.set(x, y, z)
    this.mesh.rotation.set(-this.set.tip * 0.7, this.set.yaw, 0, "YXZ")
    this.mesh.scale.setScalar(Math.max(0.001, size))
  }
}
/** Comes up a touch too far and settles. */
export const pop = (v: number, from: number, to: number) => {
  const t = span(v, from, to)
  return t <= 0 ? 0 : easeOutBack(t, 1.9)
}

/** A few words painted white on black, for a sign in a world. The fonts have to be in. */
export function words(text: string, { size = 92, weight = 600, wide = 512, high = 128 } = {}) {
  const canvas = document.createElement("canvas")
  canvas.width = wide
  canvas.height = high
  const c = canvas.getContext("2d")!
  c.fillStyle = "#000"
  c.fillRect(0, 0, wide, high)
  c.fillStyle = "#fff"
  c.textAlign = "center"
  c.textBaseline = "middle"
  const family = getComputedStyle(document.body).fontFamily
  c.font = `${weight} ${size}px ${family}`
  const fits = Math.min(1, (wide * 0.92) / c.measureText(text).width)
  c.font = `${weight} ${size * fits}px ${family}`
  c.fillText(text, wide / 2, high * 0.53)
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.NoColorSpace
  t.anisotropy = 4
  return t
}
