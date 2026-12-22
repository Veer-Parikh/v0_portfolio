import * as THREE from "three"
import { light } from "./light"
import type { View } from "./kit"

/** A spreading patch of colour: centre and radius in CSS pixels from the top left. */
export type Flood = { x: number; y: number; r: number }

const triangle = () => {
  const g = new THREE.BufferGeometry()
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
  return g
}
/** Display colour, not linear: the room has to match the page's CSS colours exactly. */
const flat = (hex: string, out = new THREE.Vector3()) => {
  const n = parseInt(hex.slice(1), 16)
  return out.set((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255)
}

/**
 * The room. Two layers, one for the home page and one for a project's page, each able to
 * flood from one colour to another; `wipe` uncovers the second layer.
 */
export class Ground {
  readonly mesh: THREE.Mesh
  private u = {
    uSize: { value: new THREE.Vector2() },
    uDensity: { value: 1 },
    uTime: { value: 0 },
    uHomeA: { value: new THREE.Vector3() },
    uHomeB: { value: new THREE.Vector3() },
    uPageA: { value: new THREE.Vector3() },
    uPageB: { value: new THREE.Vector3() },
    uHome: { value: new THREE.Vector3() },
    uPage: { value: new THREE.Vector3() },
    uWipe: { value: new THREE.Vector3() },
    uSpot: { value: new THREE.Vector3() },
    uStars: { value: 0 },
  }
  constructor() {
    this.mesh = new THREE.Mesh(
      triangle(),
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: this.u,
        vertexShader: "void main() { gl_Position = vec4(position.xy, 1., 1.); }",
        fragmentShader: /* glsl */ `
uniform vec2 uSize;
uniform float uDensity, uTime, uStars;
uniform vec3 uHomeA, uHomeB, uPageA, uPageB, uHome, uPage, uWipe, uSpot;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
/* Inside a flood, with an edge that ripples like liquid. */
float flood(vec2 p, vec3 c) {
  if (c.z <= 0.) return 0.;
  vec2 d = p - c.xy;
  float a = atan(d.y, d.x);
  float sway = min(c.z * .05, 16.);
  float r = c.z + sway * (sin(a * 5. + uTime * 1.3) + .6 * sin(a * 9. - uTime * 1.9));
  return 1. - smoothstep(r - 1.2, r + 1.2, length(d));
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, uSize.y * uDensity - gl_FragCoord.y) / uDensity;
  vec3 c = mix(mix(uHomeA, uHomeB, flood(p, uHome)), mix(uPageA, uPageB, flood(p, uPage)), flood(p, uWipe));
  // The lamp warms the wall it points at; corners fall away a little.
  float lamp = exp(-dot(p - uSpot.xy, p - uSpot.xy) / (uSpot.z * uSpot.z));
  vec2 q = p / uSize - vec2(.5, .42);
  c *= 1. + lamp * .035 - dot(q, q) * .07;
  if (uStars > 0.) {
    c += vec3(.05, .055, .07) * lamp * uStars;
    vec2 cell = floor(p / 46.);
    vec2 at = (cell + .15 + .7 * vec2(hash(cell), hash(cell + 7.))) * 46.;
    float twinkle = .5 + .5 * sin(uTime * (.6 + hash(cell + 3.) * 1.4) + hash(cell) * 40.);
    float size = .5 + hash(cell + 5.) * .75;
    c += uStars * step(.62, hash(cell + 1.)) * twinkle * .75 * (1. - smoothstep(size * .4, size, length(p - at)));
  }
  c += (hash(gl_FragCoord.xy) - .5) / 200.;
  gl_FragColor = vec4(c, 1.);
}`,
      }),
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = -100
  }
  resize(view: View, density: number) {
    this.u.uSize.value.set(view.w, view.h)
    this.u.uDensity.value = density
  }
  home(a: string, b: string, f: Flood) {
    flat(a, this.u.uHomeA.value)
    flat(b, this.u.uHomeB.value)
    this.u.uHome.value.set(f.x, f.y, f.r)
  }
  page(a: string, b: string, f: Flood) {
    flat(a, this.u.uPageA.value)
    flat(b, this.u.uPageB.value)
    this.u.uPage.value.set(f.x, f.y, f.r)
  }
  wipe(f: Flood) {
    this.u.uWipe.value.set(f.x, f.y, f.r)
  }
  spot(x: number, y: number, r: number, time: number, stars: number) {
    this.u.uSpot.value.set(x, y, r)
    this.u.uTime.value = time
    this.u.uStars.value = stars
  }
}

const MOST = 72

/** Soft shadows, laid down fresh every frame: ellipses on the floor, rounded cards on the wall. */
export class Shadows {
  readonly mesh: THREE.Mesh
  private at = new Float32Array(MOST * 3)
  private across = new Float32Array(MOST * 3)
  private up = new Float32Array(MOST * 3)
  private look = new Float32Array(MOST * 2)
  private n = 0
  private g = new THREE.InstancedBufferGeometry()

  constructor() {
    this.g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
    this.g.setIndex([0, 1, 2, 0, 2, 3])
    const add = (name: string, data: Float32Array, size: number) => {
      const a = new THREE.InstancedBufferAttribute(data, size)
      a.setUsage(THREE.DynamicDrawUsage)
      this.g.setAttribute(name, a)
    }
    add("aAt", this.at, 3)
    add("aAcross", this.across, 3)
    add("aUp", this.up, 3)
    add("aLook", this.look, 2)
    this.mesh = new THREE.Mesh(
      this.g,
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        transparent: true,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.ZeroFactor,
        blendDst: THREE.SrcColorFactor,
        uniforms: { uNight: light.uNight },
        vertexShader: /* glsl */ `
attribute vec3 aAt, aAcross, aUp;
attribute vec2 aLook;
varying vec2 vP;
varying vec2 vLook;
void main() {
  vP = position.xy;
  vLook = aLook;
  gl_Position = projectionMatrix * viewMatrix * vec4(aAt + aAcross * position.x + aUp * position.y, 1.);
}`,
        fragmentShader: /* glsl */ `
uniform float uNight;
varying vec2 vP;
varying vec2 vLook;
void main() {
  float a;
  if (vLook.y < .5) {
    float d = clamp(1. - length(vP), 0., 1.);
    a = d * d * (3. - 2. * d);
  } else {
    vec2 e = smoothstep(vec2(0.), vec2(.62), 1. - abs(vP));
    a = e.x * e.y;
  }
  a *= vLook.x * (1. - uNight);
  gl_FragColor = vec4(mix(vec3(1.), vec3(.2, .22, .3), a), 1.);
}`,
      }),
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = -90
  }
  begin() {
    this.n = 0
  }
  /** Ellipse on the floor under something. */
  floor(x: number, y: number, z: number, halfWidth: number, halfDepth: number, dark: number) {
    this.put([x, y, z], [halfWidth, 0, 0], [0, 0, -halfDepth], dark, 0)
  }
  /** Card-shaped shadow facing along the given axes. */
  card(at: number[], across: number[], up: number[], dark: number) {
    this.put(at, across, up, dark, 1)
  }
  private put(at: number[], across: number[], up: number[], dark: number, kind: number) {
    if (this.n >= MOST || dark < 0.004) return
    const i = this.n++
    this.at.set(at, i * 3)
    this.across.set(across, i * 3)
    this.up.set(up, i * 3)
    this.look[i * 2] = dark
    this.look[i * 2 + 1] = kind
  }
  end() {
    this.g.instanceCount = this.n
    this.mesh.visible = this.n > 0
    if (this.n) for (const k of ["aAt", "aAcross", "aUp", "aLook"]) (this.g.attributes[k] as THREE.BufferAttribute).needsUpdate = true
  }
}
