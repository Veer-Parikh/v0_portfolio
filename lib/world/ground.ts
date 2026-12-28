import * as THREE from "three"
import { LAMP, type Room } from "../rooms"
import { FLOOD, light } from "./light"

/** A spreading patch of colour: centre and radius in CSS pixels from the top left. */
export type Flood = { x: number; y: number; r: number }

const triangle = () => {
  const g = new THREE.BufferGeometry()
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
  return g
}
type Pair = { value: [THREE.Vector3, THREE.Vector3] }
const pair = (): Pair => ({ value: [new THREE.Vector3(), new THREE.Vector3()] })
/** Display colour, not linear: the room has to match the page's CSS colours exactly. */
const flat = (hex: string, out: THREE.Vector3) => {
  const n = parseInt(hex.slice(1), 16)
  out.set((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255)
}
/** A room's walls with the lights on, and with them off. */
const walls = ({ light, dark }: Room, { value }: Pair) => {
  flat(light.wall, value[0])
  flat(dark.wall, value[1])
}

/**
 * The room. Two layers, one for the home page and one for a project's page, each able to
 * flood from one colour to another; `wipe` uncovers the second layer.
 */
export class Ground {
  readonly mesh: THREE.Mesh
  /** The same wall again, in front of things that should be gone before they get to the top or the bottom. */
  readonly veil: THREE.Mesh
  private u = {
    uScreen: light.uScreen,
    uTime: light.uTime,
    uDusk: light.uDusk,
    uChange: light.uChange,
    uHomeA: pair(),
    uHomeB: pair(),
    uPageA: pair(),
    uPageB: pair(),
    uHome: { value: new THREE.Vector3() },
    uPage: { value: new THREE.Vector3() },
    uWipe: { value: new THREE.Vector3() },
    uSpot: { value: new THREE.Vector3() },
    uStars: { value: 0 },
    uVeil: { value: new THREE.Vector4() },
  }
  constructor() {
    const layer = (alpha: string, transparent: boolean) =>
      new THREE.Mesh(
        triangle(),
        new THREE.ShaderMaterial({
          depthTest: false,
          depthWrite: false,
          transparent,
          uniforms: this.u,
          vertexShader: "void main() { gl_Position = vec4(position.xy, 1., 1.); }",
          fragmentShader: /* glsl */ `
${FLOOD}
uniform float uStars;
uniform vec4 uVeil;
uniform vec3 uHomeA[2], uHomeB[2], uPageA[2], uPageB[2], uHome, uPage, uWipe, uSpot;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 p = place();
  float alpha = ${alpha};
  if (alpha <= 0.) discard;
  float dusk = darkness(p);
  vec3 home = mix(mix(uHomeA[0], uHomeA[1], dusk), mix(uHomeB[0], uHomeB[1], dusk), flood(p, uHome));
  vec3 page = mix(mix(uPageA[0], uPageA[1], dusk), mix(uPageB[0], uPageB[1], dusk), flood(p, uPage));
  vec3 c = mix(home, page, flood(p, uWipe));
  // The lamp warms the wall it points at, and is all there is to see it by in the dark. Corners fall away a little.
  float lamp = exp(-dot(p - uSpot.xy, p - uSpot.xy) / (uSpot.z * uSpot.z));
  vec2 q = p / uScreen.xy - vec2(.5, .42);
  c *= 1. + lamp * .035 * (1. - dusk) - dot(q, q) * .07;
  c += (c * ${LAMP.share} + ${LAMP.more}) * lamp * dusk * (1. - uStars);
  if (uStars > 0.) {
    c += vec3(.05, .055, .07) * lamp * uStars;
    vec2 cell = floor(p / 46.);
    vec2 at = (cell + .15 + .7 * vec2(hash(cell), hash(cell + 7.))) * 46.;
    float twinkle = .5 + .5 * sin(uTime * (.6 + hash(cell + 3.) * 1.4) + hash(cell) * 40.);
    float size = .5 + hash(cell + 5.) * .75;
    c += uStars * step(.62, hash(cell + 1.)) * twinkle * .75 * (1. - smoothstep(size * .4, size, length(p - at)));
  }
  c += (hash(gl_FragCoord.xy) - .5) / 200.;
  gl_FragColor = vec4(c, alpha);
}`,
        }),
      )
    this.mesh = layer("1.", false)
    this.mesh.renderOrder = -100
    this.veil = layer("max(smoothstep(uVeil.y, uVeil.x, p.y), smoothstep(uVeil.z, uVeil.w, p.y))", true)
    this.veil.renderOrder = 50
    this.veil.visible = false
    for (const m of [this.mesh, this.veil]) m.frustumCulled = false
  }
  /** Heights in CSS pixels: covered down to the first and clear from the second, then clear to the third and covered from the last. */
  hide(from: number, to: number, clear: number, covered: number) {
    this.u.uVeil.value.set(from, to, clear, covered)
  }
  home(a: Room, b: Room, f: Flood) {
    walls(a, this.u.uHomeA)
    walls(b, this.u.uHomeB)
    this.u.uHome.value.set(f.x, f.y, f.r)
  }
  page(a: Room, b: Room, f: Flood) {
    walls(a, this.u.uPageA)
    walls(b, this.u.uPageB)
    this.u.uPage.value.set(f.x, f.y, f.r)
  }
  wipe(f: Flood) {
    this.u.uWipe.value.set(f.x, f.y, f.r)
  }
  spot(x: number, y: number, r: number, stars: number) {
    this.u.uSpot.value.set(x, y, r)
    this.u.uStars.value = stars
  }
}

/** While the lights change, the last of the light splits into its colours along the edge, on the dark side of it. */
export class Edge {
  readonly mesh: THREE.Mesh
  constructor() {
    const { uScreen, uTime, uDusk, uChange, uSpectrum } = light
    this.mesh = new THREE.Mesh(
      triangle(),
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        transparent: true,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcColorFactor,
        uniforms: { uScreen, uTime, uDusk, uChange, uSpectrum },
        vertexShader: "void main() { gl_Position = vec4(position.xy, 0., 1.); }",
        fragmentShader: /* glsl */ `
${FLOOD}
uniform sampler2D uSpectrum;
void main() {
  float away = inside(place(), uChange) * (1. - 2. * uDusk);
  if (away < -1.5 || away > 110.) discard;
  vec3 split = textureLod(uSpectrum, vec2(mix(655., 415., clamp(away / 40., 0., 1.)) / 3400., .5), 0.).rgb;
  vec3 c = split * exp(-away * .055) * .3 + exp(-away * .5) * .9;
  gl_FragColor = vec4(pow(c, vec3(1. / 2.2)) * smoothstep(-1.5, 1., away), 1.);
}`,
      }),
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 100
  }
  update() {
    this.mesh.visible = light.uChange.value.z > 0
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
