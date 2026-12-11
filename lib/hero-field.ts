import * as THREE from "three"
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js"
import { nameGlyphs } from "./glyphs"
import { clamp01 } from "@/lib/path-morph"

/*
 * Hero "vector specimen": the name drawn as thousands of particles sampled along the
 * real bezier outlines of Instrument Serif, with a solid fill on top. The cursor is a
 * loupe: inside it the fill is cut away, the bezier construction (anchors + handles)
 * lights up, and particles burst out of the plane towards the camera.
 *
 * World units are CSS pixels with the origin at the canvas centre and +y up, so the
 * z = 0 plane maps 1:1 onto the DOM and lines up with the (invisible) <h1>.
 */

export type LineLayout = { x: number; baseline: number; size: number }
type Outline = { d: string; handles: readonly (readonly number[])[]; anchors: readonly (readonly number[])[] }
type Readout = (x: number, y: number, strength: number, units: [number, number] | null, radius: number) => void

const particleVertex = /* glsl */ `
uniform float uTime, uIntro, uPR, uLensR, uLens, uCamZ;
uniform vec3 uMouse;
attribute vec3 aStart;
attribute float aSeed, aKind;
varying float vAlpha, vHot, vKind;
void main() {
  float k = clamp(uIntro * 1.75 - aSeed * 0.75, 0.0, 1.0);
  k = k < 0.5 ? 4.0 * k * k * k : 1.0 - pow(-2.0 * k + 2.0, 3.0) / 2.0;
  vec3 p = mix(aStart, position, k);
  float sw = (1.0 - k) * (2.0 + aSeed * 3.0);
  float c = cos(sw), s = sin(sw);
  p.xz = mat2(c, -s, s, c) * p.xz;
  p.z = min(p.z, uCamZ * 0.45); // never let the swirl brush past the lens
  p += vec3(sin(uTime * 1.3 + aSeed * 40.0) * 0.7, cos(uTime * 1.1 + aSeed * 31.0) * 0.7,
            sin(uTime * 0.7 + aSeed * 63.0) * 7.0) * k;
  vec2 d = p.xy - uMouse.xy;
  float dist = length(d);
  float f = exp(-dist * dist / (uLensR * uLensR)) * uLens * k;
  vec2 dir = dist > 0.001 ? d / dist : vec2(0.0);
  p.xy += dir * f * 30.0 + vec2(-dir.y, dir.x) * f * 22.0 * sin(aSeed * 6.283 + uTime * 1.7);
  p.z += f * (80.0 + 190.0 * aSeed);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = min((1.35 + f * 2.4 + (1.0 - k) * 1.6) * uPR * (uCamZ / -mv.z), 9.0 * uPR);
  vHot = f;
  vKind = aKind;
  vAlpha = 0.35 + 0.65 * k;
}`
const particleFragment = /* glsl */ `
varying float vAlpha, vHot, vKind;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.15, d) * vAlpha;
  vec3 col = mix(vec3(0.86, 0.89, 0.97), vec3(0.58, 0.68, 1.0), clamp(vHot * 1.6, 0.0, 1.0));
  if (vKind > 0.5) col = vec3(0.32, 0.45, 1.0);
  gl_FragColor = vec4(col, a);
}`
const lensVertex = /* glsl */ `
varying vec2 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xy;
  gl_Position = projectionMatrix * viewMatrix * w;
}`
const fillFragment = /* glsl */ `
uniform vec3 uMouse, uColor;
uniform float uLensR, uLens, uFill;
varying vec2 vW;
void main() {
  float d = length(vW - uMouse.xy);
  float cut = mix(1.0, smoothstep(uLensR * 0.5, uLensR * 0.98, d), uLens);
  gl_FragColor = vec4(uColor, uFill * cut);
}`
const constructionFragment = /* glsl */ `
uniform vec3 uMouse, uColor;
uniform float uLensR, uLens, uBase;
varying vec2 vW;
void main() {
  float d = length(vW - uMouse.xy);
  float lit = smoothstep(uLensR * 1.05, uLensR * 0.35, d) * uLens;
  gl_FragColor = vec4(uColor, clamp(uBase + lit, 0.0, 1.0));
}`
const anchorVertex = /* glsl */ `
uniform float uPR;
varying vec2 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xy;
  gl_Position = projectionMatrix * viewMatrix * w;
  gl_PointSize = 5.0 * uPR;
}`
const anchorFragment = /* glsl */ `
uniform vec3 uMouse, uColor;
uniform float uLensR, uLens, uBase;
varying vec2 vW;
void main() {
  vec2 q = abs(gl_PointCoord - 0.5);
  if (max(q.x, q.y) > 0.5) discard;
  float edge = step(0.3, max(q.x, q.y));
  float d = length(vW - uMouse.xy);
  float lit = smoothstep(uLensR * 1.05, uLensR * 0.35, d) * uLens;
  vec3 col = mix(vec3(0.03, 0.035, 0.05), uColor, edge);
  gl_FragColor = vec4(col, clamp(uBase + lit, 0.0, 1.0));
}`
const dustVertex = /* glsl */ `
uniform float uTime, uPR, uCamZ;
attribute float aSeed;
varying float vA;
void main() {
  vec3 p = position;
  p.y += mod(uTime * (6.0 + aSeed * 10.0) + aSeed * 900.0, 900.0) - 450.0;
  p.x += sin(uTime * 0.3 + aSeed * 20.0) * 18.0;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = min((0.8 + aSeed * 1.6) * uPR * (uCamZ / -mv.z), 6.0 * uPR);
  vA = 0.12 + 0.35 * aSeed;
}`
const dustFragment = /* glsl */ `
varying float vA;
void main() {
  float d = length(gl_PointCoord - 0.5);
  gl_FragColor = vec4(0.55, 0.64, 0.95, smoothstep(0.5, 0.0, d) * vA);
}`

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

export function createHeroField(canvas: HTMLCanvasElement, readout: Readout) {
  let renderer: THREE.WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" })
  } catch {
    return null
  }
  const pr = Math.min(window.devicePixelRatio || 1, 1.75)
  renderer.setPixelRatio(pr)
  renderer.setClearColor(0x000000, 0)
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(35, 1, 1, 6000)
  const shared = {
    uTime: { value: 0 },
    uMouse: { value: new THREE.Vector3(-9999, -9999, 0) },
    uLensR: { value: 120 },
    uLens: { value: 0 },
    uPR: { value: pr },
    uCamZ: { value: 1000 },
  }
  const intro = { value: 0 }
  const fill = { value: 0 }
  const handleBase = { value: 0 }

  const particleMat = new THREE.ShaderMaterial({
    vertexShader: particleVertex,
    fragmentShader: particleFragment,
    uniforms: { ...shared, uIntro: intro },
    transparent: true,
    depthWrite: false,
  })
  const fillMat = (color: string) =>
    new THREE.ShaderMaterial({
      vertexShader: lensVertex,
      fragmentShader: fillFragment,
      uniforms: { ...shared, uFill: fill, uColor: { value: new THREE.Color(color) } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  const inkMat = fillMat("#f2f3f6")
  const dotMat = fillMat("#4566ff")
  const handleMat = new THREE.ShaderMaterial({
    vertexShader: lensVertex,
    fragmentShader: constructionFragment,
    uniforms: { ...shared, uBase: handleBase, uColor: { value: new THREE.Color("#7f95f0") } },
    transparent: true,
    depthWrite: false,
  })
  const anchorMat = new THREE.ShaderMaterial({
    vertexShader: anchorVertex,
    fragmentShader: anchorFragment,
    uniforms: { ...shared, uBase: handleBase, uColor: { value: new THREE.Color("#c3d0ff") } },
    transparent: true,
    depthWrite: false,
  })

  // Background depth dust, which parallaxes against the flat specimen plane.
  const dustCount = window.innerWidth < 700 ? 380 : 900
  const dustGeo = new THREE.BufferGeometry()
  const dustPos = new Float32Array(dustCount * 3)
  const dustSeed = new Float32Array(dustCount)
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 2600
    dustPos[i * 3 + 1] = (Math.random() - 0.5) * 900
    dustPos[i * 3 + 2] = -150 - Math.random() * 1300
    dustSeed[i] = Math.random()
  }
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3))
  dustGeo.setAttribute("aSeed", new THREE.BufferAttribute(dustSeed, 1))
  const dust = new THREE.Points(
    dustGeo,
    new THREE.ShaderMaterial({
      vertexShader: dustVertex,
      fragmentShader: dustFragment,
      uniforms: shared,
      transparent: true,
      depthWrite: false,
    }),
  )
  dust.frustumCulled = false
  scene.add(dust)

  const name = new THREE.Group()
  scene.add(name)
  const svgNS = "http://www.w3.org/2000/svg"
  const loader = new SVGLoader()

  let width = 1,
    height = 1,
    layouts: LineLayout[] = []

  function clearName() {
    for (const child of [...name.children]) {
      name.remove(child)
      ;(child as THREE.Mesh).geometry?.dispose()
    }
  }

  function build(lines: LineLayout[]) {
    layouts = lines
    clearName()
    const outlines: { o: Outline; x: number; baseline: number; size: number; kind: number }[] = []
    lines.forEach((l, i) => outlines.push({ o: nameGlyphs.lines[i], ...l, kind: 0 }))
    const last = lines[1]
    if (last)
      outlines.push({
        o: nameGlyphs.dot,
        x: last.x + nameGlyphs.lines[1].advance * (last.size / 1000),
        baseline: last.baseline,
        size: last.size,
        kind: 1,
      })

    const toWorld = (fx: number, fy: number, l: { x: number; baseline: number; size: number }) => [
      l.x + fx * (l.size / 1000) - width / 2,
      height / 2 - (l.baseline + fy * (l.size / 1000)),
    ]
    const spacing = width < 700 ? 1.9 : 1.45
    const targets: number[] = [],
      starts: number[] = [],
      seeds: number[] = [],
      kinds: number[] = []
    const handlePts: number[] = [],
      anchorPts: number[] = []

    for (const item of outlines) {
      const scale = item.size / 1000
      // Parse once: the same curves give the fill shapes and the outline samples.
      const data = loader.parse(`<svg xmlns="${svgNS}"><path d="${item.o.d}"/></svg>`)
      for (const p of data.paths) {
        for (const sub of p.subPaths) {
          const n = Math.max(8, Math.floor((sub.getLength() * scale) / spacing))
          for (const pt of sub.getSpacedPoints(n).slice(0, n)) {
            const [x, y] = toWorld(pt.x, pt.y, item)
            targets.push(x, y, 0)
            const a = Math.random() * Math.PI * 2,
              r = 250 + Math.random() * Math.max(width, 900) * 0.6
            starts.push(Math.cos(a) * r, Math.sin(a) * r * 0.55, -1400 + Math.random() * 1700)
            seeds.push(Math.random())
            kinds.push(item.kind)
          }
        }
        const geo = new THREE.ShapeGeometry(p.toShapes(), 6)
        const mesh = new THREE.Mesh(geo, item.kind ? dotMat : inkMat)
        mesh.scale.set(scale, -scale, 1)
        mesh.position.set(item.x - width / 2, height / 2 - item.baseline, -0.5)
        mesh.renderOrder = 1
        name.add(mesh)
      }
      for (const [x1, y1, x2, y2] of item.o.handles) {
        handlePts.push(...toWorld(x1, y1, item), 0.5, ...toWorld(x2, y2, item), 0.5)
      }
      for (const [x, y] of item.o.anchors) anchorPts.push(...toWorld(x, y, item), 1)
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute("position", new THREE.Float32BufferAttribute(targets, 3))
    geo.setAttribute("aStart", new THREE.Float32BufferAttribute(starts, 3))
    geo.setAttribute("aSeed", new THREE.Float32BufferAttribute(seeds, 1))
    geo.setAttribute("aKind", new THREE.Float32BufferAttribute(kinds, 1))
    const points = new THREE.Points(geo, particleMat)
    points.frustumCulled = false
    points.renderOrder = 3
    name.add(points)

    const hGeo = new THREE.BufferGeometry()
    hGeo.setAttribute("position", new THREE.Float32BufferAttribute(handlePts, 3))
    const handles = new THREE.LineSegments(hGeo, handleMat)
    handles.renderOrder = 2
    name.add(handles)
    const aGeo = new THREE.BufferGeometry()
    aGeo.setAttribute("position", new THREE.Float32BufferAttribute(anchorPts, 3))
    const anchors = new THREE.Points(aGeo, anchorMat)
    anchors.renderOrder = 4
    name.add(anchors)
    schedule()
  }

  function resize(w: number, h: number, lines: LineLayout[]) {
    width = Math.max(1, w)
    height = Math.max(1, h)
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.position.set(0, 0, height / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)))
    shared.uCamZ.value = camera.position.z
    camera.near = 1
    camera.far = camera.position.z + 3000
    camera.updateProjectionMatrix()
    shared.uLensR.value = Math.max(70, Math.min(150, lines[0]?.size * 0.42 || 120))
    build(lines)
  }

  // Pointer state (CSS px relative to the canvas).
  const pointer = { x: 0, y: 0, active: false, last: -1e9 }
  const lens = new THREE.Vector2(-9999, -9999)
  const parallax = new THREE.Vector2()
  let introStart = -1,
    raf = 0,
    visible = true,
    disposed = false,
    clock = 0,
    lastNow = 0
  const wanderOn = () => !pointer.active || clock - pointer.last > 3.2

  function frame(now: number) {
    raf = 0
    if (disposed || !visible) return
    const dt = Math.min(0.1, lastNow ? (now - lastNow) / 1000 : 0.016)
    lastNow = now
    tick(dt)
    schedule()
  }
  function tick(dt: number) {
    clock += dt
    shared.uTime.value = clock

    if (introStart >= 0) {
      const t = clock - introStart
      intro.value = clamp01(t / 2.4)
      fill.value = ease(clamp01((t - 1.7) / 1.0))
      handleBase.value = 0.55 * clamp01((t - 0.5) / 0.5) * (1 - clamp01((t - 1.9) / 0.9)) + 0.035 * clamp01((t - 2.2) / 0.6)
    }

    // Lens target: the pointer, or a slow Lissajous wander across the name when idle.
    let tx: number, ty: number, strength: number
    const l0 = layouts[0],
      l1 = layouts[1]
    if (!wanderOn()) {
      tx = pointer.x - width / 2
      ty = height / 2 - pointer.y
      strength = 1
    } else if (l0 && l1) {
      const cx = l0.x + (nameGlyphs.lines[1].advance * l1.size) / 2000 - width / 2
      const cy = height / 2 - (l0.baseline + l1.baseline) / 2 + l0.size * 0.18
      tx = cx + Math.sin(clock * 0.37) * (nameGlyphs.lines[1].advance * l1.size) / 2300
      ty = cy + Math.sin(clock * 0.61 + 1.2) * (l1.baseline - l0.baseline) * 0.55
      strength = 0.85 * clamp01(intro.value * 1.4 - 0.4) * fill.value
    } else {
      tx = ty = 0
      strength = 0
    }
    const follow = 1 - Math.exp(-dt * (wanderOn() ? 3 : 14))
    if (lens.x < -9000) lens.set(tx, ty)
    lens.x += (tx - lens.x) * follow
    lens.y += (ty - lens.y) * follow
    shared.uMouse.value.set(lens.x, lens.y, 0)
    shared.uLens.value += (strength - shared.uLens.value) * (1 - Math.exp(-dt * 5))

    // Parallax: the dust volume turns against the specimen plane.
    const px = wanderOn() ? Math.sin(clock * 0.2) * 0.3 : pointer.x / width - 0.5
    const py = wanderOn() ? Math.cos(clock * 0.17) * 0.2 : pointer.y / height - 0.5
    parallax.x += (px - parallax.x) * (1 - Math.exp(-dt * 2))
    parallax.y += (py - parallax.y) * (1 - Math.exp(-dt * 2))
    dust.rotation.y = parallax.x * 0.22
    dust.rotation.x = parallax.y * 0.12

    // Report lens position in font units of the nearest line, for the HUD.
    let units: [number, number] | null = null
    const near = layouts.reduce<LineLayout | null>(
      (best, l) =>
        !best || Math.abs(height / 2 - lens.y - l.baseline) < Math.abs(height / 2 - lens.y - best.baseline) ? l : best,
      null,
    )
    if (near) units = [((lens.x + width / 2 - near.x) * 1000) / near.size, ((near.baseline - (height / 2 - lens.y)) * 1000) / near.size]
    readout(lens.x + width / 2, height / 2 - lens.y, shared.uLens.value, units, shared.uLensR.value)

    renderer.render(scene, camera)
  }
  function schedule() {
    if (!raf && !disposed && visible) raf = requestAnimationFrame(frame)
  }

  return {
    resize,
    start() {
      if (introStart < 0) introStart = clock
      schedule()
    },
    pointer(x: number, y: number, active: boolean) {
      pointer.x = x
      pointer.y = y
      pointer.active = active
      pointer.last = clock
    },
    setVisible(v: boolean) {
      visible = v
      if (v) {
        lastNow = 0
        schedule()
      }
    },
    dispose() {
      disposed = true
      cancelAnimationFrame(raf)
      clearName()
      dustGeo.dispose()
      ;[particleMat, inkMat, dotMat, handleMat, anchorMat, dust.material as THREE.Material].forEach((m) => m.dispose())
      renderer.dispose()
    },
  }
}
export type HeroField = NonNullable<ReturnType<typeof createHeroField>>
