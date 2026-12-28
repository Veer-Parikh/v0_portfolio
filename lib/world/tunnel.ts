import * as THREE from "three"
import { BEND, bend, DIVE, FACTS, LONG, PIECES, ride } from "./cues"
import { clear, DISC, make } from "./materials"
import { chance, clamp, smooth } from "./math"
import { BACK } from "./nameplate"
import type { Act, Moment } from "./opening"
import type { Prints } from "./prints"

/*
 * Into the grooves. The hole in the dot of the i leads into a tunnel of 5,000 pieces of metal, and
 * the tunnel leads back into the room. It has a size of its own: as it is entered, all of it fits in
 * the hole. So it is a second scene, drawn over the room wherever its mouth or its walls are.
 */

/** Radius of the mouth, of the wall behind the pieces, and of the hole at the end. */
const MOUTH = 3.2
const WALL = 4.4
const END = 1.3
const RINGS = 100
const EACH = PIECES / RINGS

/** From outside, only what can be seen through the mouth is there. Behind the menu, it is all a little darker. */
const THROUGH = /* glsl */ `
float calm() { return mix(.22, 1., smoothstep(34., 150., place().y)); }
uniform float uMouth;
void through() {
  if (cameraPosition.z <= 0.) return;
  vec2 at = mix(cameraPosition.xy, vPos.xy, cameraPosition.z / (cameraPosition.z - vPos.z));
  if (length(at) > uMouth) discard;
}`

function pieces(uniforms: Record<string, THREE.IUniform>) {
  const box = new THREE.BoxGeometry(1, 1, 1)
  const g = new THREE.InstancedBufferGeometry()
  g.index = box.index
  g.setAttribute("position", box.attributes.position)
  g.setAttribute("normal", box.attributes.normal)
  const data = new Float32Array(PIECES * 4)
  for (let i = 0; i < PIECES; i++) {
    const ring = Math.floor(i / EACH)
    const angle = (((i % EACH) + 0.5) / EACH) * Math.PI * 2 + ring * 0.013
    data.set([angle, -1.4 - (ring + chance(i) * 0.6) * ((LONG - 3) / RINGS), 0.5 + chance(i + 9000) * 1.05, chance(i + 4000)], i * 4)
  }
  g.setAttribute("aPiece", new THREE.InstancedBufferAttribute(data, 4))
  g.instanceCount = PIECES
  const material = make(
    /* glsl */ `
varying vec4 vPiece;
uniform float uPulse;
${DISC}
${THROUGH}
void main() {
  through();
  vec3 n = normalize(vNormal);
  vec3 v = normalize(cameraPosition - vPos);
  float away = max(cameraPosition.z - vPos.z, 0.);
  float seed = vPiece.w;
  // Each piece lies a little differently, so each catches a slightly different colour.
  float a = vPiece.x + (seed - .5) * .16;
  vec3 round = vec3(-sin(a), cos(a), 0.);
  vec3 along = vec3(0., 0., 1.);
  float near = smoothstep(36., 7., away + seed * 13.);
  float pulse = exp(-pow((away - uPulse) * .16, 2.));
  vec3 g = rainbow(normalize(uLamp - vPos) + v, round, along, 1.5) * 1.15
    + rainbow(normalize(vec3(-uLamp.xy, uLamp.z - 24.) - vPos) + v, vec3(-round.y, round.x, 0.), along, 1.2) * .75;
  float up = max(dot(n, -normalize(vec3(cos(vPiece.x), sin(vPiece.x), 0.))), 0.);
  vec3 c = vec3(.02, .022, .028) * (1. + 2.4 * up);
  c += g * (.07 + 1.05 * near * (.35 + .65 * step(.12, seed)) + pulse * .5) * (.45 + .55 * up);
  c *= exp(-away * .017) * calm();
  gl_FragColor = vec4(display(c), 1.);
}`,
    uniforms,
    {
      vertexShader: /* glsl */ `
attribute vec4 aPiece;
varying vec3 vPos;
varying vec3 vNormal;
varying vec4 vPiece;
${BEND}
void main() {
  // The first of these lies at the bottom, and is turned round to its place.
  float c = cos(aPiece.x), s = sin(aPiece.x);
  vec3 p = position * vec3(.17, .33, aPiece.z);
  p.x += 3.62;
  p.xy = mat2(c, s, -s, c) * p.xy;
  p.z += aPiece.y;
  p.xy += bend(p.z);
  vPos = p;
  vNormal = vec3(mat2(c, s, -s, c) * normal.xy, normal.z);
  vPiece = aPiece;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`,
    },
  )
  return new THREE.Mesh(g, material)
}

function wall(uniforms: Record<string, THREE.IUniform>) {
  const g = new THREE.CylinderGeometry(WALL, WALL, LONG, 48, 90, true).rotateX(Math.PI / 2).translate(0, 0, -LONG / 2)
  return new THREE.Mesh(
    g,
    make(
      /* glsl */ `
${THROUGH}
void main() {
  through();
  gl_FragColor = vec4(display(vec3(.0024, .0027, .0034)), 1.);
}`,
      uniforms,
      {
        side: THREE.BackSide,
        vertexShader: /* glsl */ `
varying vec3 vPos;
${BEND}
void main() {
  vec3 p = position;
  p.xy += bend(p.z);
  vPos = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`,
      },
    ),
  )
}

/** The disc at the end. The room is behind its hole. */
function end(uniforms: Record<string, THREE.IUniform>) {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(END, WALL + 0.4, 128),
    make(
      /* glsl */ `
${DISC}
${THROUGH}
void main() {
  through();
  float r = length(vLocal.xy);
  vec3 radial = vec3(vLocal.xy / r, 0.);
  vec3 v = normalize(cameraPosition - vPos);
  vec3 groove = cross(vec3(0., 0., 1.), radial);
  float away = cameraPosition.z - vPos.z;
  float rim = (r - ${END.toFixed(2)}) / 1.3;
  float data = smoothstep(.62, .66, rim);
  vec3 c = vec3(.016, .017, .021) + grating(v, radial, groove, 12.) * mix(.08, .5, data);
  c += (.09 + .05 * sin(r * 90.)) * (1. - data) * smoothstep(.0, .3, rim);
  c += textureLod(uSpectrum, vec2(mix(400., 670., clamp(rim * 1.2, 0., 1.)) / 3400., .5), 0.).rgb * exp(-rim * 3.2) * 1.5;
  c *= exp(-away * .017);
  gl_FragColor = vec4(display(c), 1.);
}`,
      uniforms,
    ),
  )
  mesh.position.z = -LONG
  return mesh
}

/** Something said in large letters, across the way. */
function fact(map: THREE.IUniform<THREE.Texture>) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 0.42),
    make(
      /* glsl */ `
uniform sampler2D map;
uniform float uShow;
void main() {
  vec2 q = vUv * 2. - 1.;
  float word = texture2D(map, vUv).r;
  // A little darker round the words, whatever is lit up behind them.
  float shade = .62 * smoothstep(1., .25, length(q * vec2(.96, 1.)));
  float a = max(word, shade) * uShow;
  gl_FragColor = vec4(vec3(.985) * word * uShow, a);
}`,
      { map, uShow: { value: 0 } },
      { ...clear, depthTest: false, depthWrite: false },
    ),
  )
  mesh.renderOrder = 5
  return mesh
}

const TAN = (fov: number) => Math.tan((fov * Math.PI) / 360)
const level = new THREE.Quaternion()

export class Tunnel implements Act {
  readonly group = new THREE.Group()
  readonly inside = new THREE.Scene()
  readonly labels = []
  part = { title: true, fall: 0, crumbled: -1e3, dark: false, calm: false }
  night = false
  private lamp = { value: new THREE.Vector3() }
  private mouth = { value: 0 }
  private pulse = { value: 0 }
  private facts: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[]
  /** The same eye, as the room has it and as the tunnel does. */
  private eye = new THREE.PerspectiveCamera()
  private within = new THREE.PerspectiveCamera()
  private p = 0

  constructor(prints: Prints) {
    const uniforms = { uLamp: this.lamp, uMouth: this.mouth, uPulse: this.pulse }
    this.facts = FACTS.map((_, i) => fact(prints.of(`fact/${i}`)))
    this.inside.add(wall(uniforms), pieces(uniforms), end(uniforms), ...this.facts)
    for (const o of this.inside.children) o.frustumCulled = false
  }

  update({ p, view, lamp, time, camera, hole }: Moment) {
    this.p = p
    this.part.title = p < 0.5
    this.part.calm = p > 0 && p < DIVE
    const { eye, within } = this
    const base = camera.fov
    this.pulse.value = ((time * 0.42) % 1) * 130 - 12
    this.mouth.value = MOUTH * smooth(0, 0.02, p)
    /** Tunnel units to the room's, at the mouth. */
    const k = hole.r / MOUTH
    eye.aspect = within.aspect = camera.aspect

    if (p < DIVE) {
      const q = clamp((p - 0.01) / (DIVE - 0.01))
      const far = camera.position.z - BACK
      const d = far * (k / far) ** (q * q * (1.7 - 0.7 * q))
      const aside = (d / far) * (1 - smooth(0, 0.62, q))
      eye.position.set(hole.x + (camera.position.x - hole.x) * aside, hole.y + (camera.position.y - hole.y) * aside, BACK + d)
      eye.quaternion.copy(camera.quaternion).slerp(level.identity(), smooth(0, 0.62, q))
      eye.fov = within.fov = base
      eye.near = clamp(d * 0.3, 0.0004, 0.1)
      eye.far = camera.far
      within.position.set((eye.position.x - hole.x) / k, (eye.position.y - hole.y) / k, d / k)
      within.quaternion.copy(eye.quaternion)
      within.near = Math.max(0.05, (d / k) * 0.2)
      within.far = d / k + LONG * 1.2
      // The hole is about to be all there is to see.
      this.night = hole.r / (d * TAN(base)) > 0.8
    } else {
      const { place: z, speed } = ride(p)
      // Free to look about in the middle, but not while going through a hole.
      const loose = smooth(0, -14, z) * smooth(-LONG, -LONG + 18, z)
      const [here, ahead] = [bend(z), bend(z - 8)]
      // It is entered looking straight ahead.
      const into = smooth(1, -12, z)
      ahead.x *= into
      ahead.y *= into
      const [x, y] = [lamp.x * 1.15 * loose, lamp.y * 0.8 * loose]
      within.position.set(here.x + x, here.y + y, z)
      within.up.set(Math.sin(z * 0.045) * 0.4 * loose, 1, 0)
      within.lookAt(ahead.x + x * 0.35, ahead.y + y * 0.35, z - 8)
      within.fov = base + 20 * smooth(90, 430, -speed) * loose
      within.near = 0.05
      within.far = LONG * 1.2
      this.night = END / ((z + LONG) * TAN(within.fov)) < (view.tall ? 1 : 1.4) && z > -LONG
    }
    eye.updateProjectionMatrix()
    within.updateProjectionMatrix()

    const { x, y, z } = within.position
    // The lamp goes ahead, over on the side that the pointer is.
    this.lamp.value.set(x + lamp.x * 3.4, y + lamp.y * 2.6 + 0.6, z - 5)
    const wide = Math.min(6.2, 8 * TAN(base) * 2 * view.w / view.h * 0.92)
    this.facts.forEach((mesh, i) => {
      const away = z - FACTS[i]
      const show = smooth(27, 14, away) * smooth(2.4, 5.6, away)
      mesh.visible = show > 0
      mesh.material.uniforms.uShow.value = show
      const at = bend(FACTS[i])
      mesh.position.set(at.x, at.y, FACTS[i])
      mesh.quaternion.copy(within.quaternion)
      mesh.scale.setScalar(wide)
    })
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    const { p, within } = this
    const outside = p < DIVE
    if (outside && p > 0) renderer.render(scene, this.eye)
    else {
      // Seen through the far end, the room comes nearer until it is all round.
      const back = 5 * (1 - smooth(0.86, 0.995, p))
      if (!outside) camera.position.z += back
      camera.updateMatrixWorld()
      renderer.render(scene, camera)
      if (!outside) camera.position.z -= back
    }
    if (p <= 0 || within.position.z <= -LONG) return
    renderer.autoClear = false
    renderer.clearDepth()
    renderer.render(this.inside, within)
    renderer.autoClear = true
  }
}
