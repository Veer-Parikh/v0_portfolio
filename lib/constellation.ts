import * as THREE from "three"

/*
 * Hero "embedding constellation". Every point has two homes:
 *   - a spot inside the letterforms of the name (sampled from the rendered <h1>), and
 *   - a spot in a 3D "embedding space" of clusters (AI, backend, data, ...).
 * uMorph blends between them (driven by scroll); the intro flies points in from deep dust.
 * Near the cursor, the formed name loosens and lifts towards the camera.
 *
 * World units are CSS pixels, origin at the canvas centre, +y up, so the z = 0 plane maps
 * 1:1 onto the DOM and the particle name sits exactly where the (transparent) <h1> is.
 */

export type Cluster = { title: string; items: string[]; color: string; accent?: boolean }
export type NameSample = { x: number; y: number; accent: boolean }
export type LabelSink = (
  clusters: { x: number; y: number; z: number }[],
  items: { x: number; y: number; z: number }[],
) => void

const vertex = /* glsl */ `
uniform float uTime, uIntro, uMorph, uPR, uCamZ, uLens, uLensR;
uniform vec3 uMouse;
uniform mat3 uRot;
attribute vec3 aCloud, aStart, aNameColor, aCloudColor;
attribute float aSeed, aSize, aKind;
varying vec3 vColor;
varying float vAlpha, vKind;

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

void main() {
  float ki = clamp(uIntro * 1.7 - aSeed * 0.7, 0.0, 1.0);
  ki = ki < 0.5 ? 4.0 * ki * ki * ki : 1.0 - pow(-2.0 * ki + 2.0, 3.0) / 2.0;
  float km = clamp(uMorph * 1.6 - (1.0 - aSeed) * 0.6, 0.0, 1.0);
  km = km * km * (3.0 - 2.0 * km);

  vec3 named = mix(aStart, position, ki);
  vec3 p = mix(named, uRot * aCloud, km);
  // Points swirl around the vertical axis while in transit (zero at both ends).
  p.xz = rot(sin(km * 3.14159) * (0.5 + aSeed * 0.9)) * p.xz;
  p += vec3(sin(uTime * 1.1 + aSeed * 40.0), cos(uTime * 0.9 + aSeed * 31.0), sin(uTime * 0.6 + aSeed * 63.0) * 4.0)
       * (0.7 + km * 4.0);

  // Cursor loosens the formed name.
  vec2 d = p.xy - uMouse.xy;
  float dist = length(d);
  float f = exp(-dist * dist / (uLensR * uLensR)) * uLens * ki * (1.0 - km);
  vec2 dir = dist > 0.001 ? d / dist : vec2(0.0);
  p.xy += dir * f * 26.0 + vec2(-dir.y, dir.x) * f * 14.0 * sin(aSeed * 6.283 + uTime * 1.5);
  p.z += f * (60.0 + 170.0 * aSeed);

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float depth = uCamZ / -mv.z;
  // Labelled nodes only swell to full size once they are in the cloud.
  float size = mix(min(aSize, 2.6), aSize, km);
  gl_PointSize = min(size * (1.0 + f * 1.6 + (1.0 - ki) * 1.2) * uPR * depth, 14.0 * uPR);

  vColor = mix(aNameColor, aCloudColor, km);
  vColor = mix(vColor, vec3(0.55, 0.65, 1.0), clamp(f * 1.4, 0.0, 1.0));
  vKind = aKind * km;
  vAlpha = (0.3 + 0.7 * ki) * mix(1.0, clamp(depth * 0.9, 0.35, 1.0), km);
}`

const fragment = /* glsl */ `
varying vec3 vColor;
varying float vAlpha, vKind;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float core = smoothstep(0.5, 0.12, d);
  // Labelled nodes become a ring + core once the cloud has formed.
  float ring = smoothstep(0.08, 0.0, abs(d - 0.4)) * vKind;
  float blob = mix(core, smoothstep(0.2, 0.05, d), vKind);
  float a = max(blob, ring) * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor, a);
}`

// Deterministic PRNG so the cloud looks the same on every visit.
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function createConstellation(canvas: HTMLCanvasElement, clusters: Cluster[], onLabels: LabelSink) {
  let renderer: THREE.WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: "high-performance" })
  } catch {
    return null
  }
  const pr = Math.min(devicePixelRatio || 1, 2)
  renderer.setPixelRatio(pr)
  renderer.setClearColor(0x000000, 0)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(35, 1, 1, 6000)
  const uniforms = {
    uTime: { value: 0 },
    uIntro: { value: 0 },
    uMorph: { value: 0 },
    uPR: { value: pr },
    uCamZ: { value: 1000 },
    uLens: { value: 0 },
    uLensR: { value: 90 },
    uMouse: { value: new THREE.Vector3(9999, 9999, 0) },
    uRot: { value: new THREE.Matrix3() },
  }
  const material = new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  const geometry = new THREE.BufferGeometry()
  const points = new THREE.Points(geometry, material)
  points.frustumCulled = false
  scene.add(points)

  let width = 1,
    height = 1,
    raf = 0,
    visible = true,
    started = false,
    introStart = 0,
    morph = 0,
    morphTarget = 0,
    lens = 0,
    lensTarget = 0,
    yaw = 0,
    pitch = 0.18,
    dragYaw = 0,
    dragPitch = 0,
    tiltX = 0,
    tiltY = 0
  const mouse = new THREE.Vector2(9999, 9999)
  const tilt = new THREE.Vector2()
  let clusterCentres: THREE.Vector3[] = []
  let nodes: THREE.Vector3[] = []
  let last = performance.now(),
    elapsed = 0

  /** Lay out name + cloud for the current canvas size. Name samples are in canvas CSS px. */
  function build(w: number, h: number, name: NameSample[]) {
    width = Math.max(1, w)
    height = Math.max(1, h)
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.position.set(0, 0, height / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)))
    camera.far = camera.position.z + 4000
    camera.updateProjectionMatrix()
    uniforms.uCamZ.value = camera.position.z
    uniforms.uLensR.value = Math.max(60, Math.min(width, height) * 0.11)

    const rand = rng(7)
    const gauss = () => Math.sqrt(-2 * Math.log(rand() + 1e-9)) * Math.cos(2 * Math.PI * rand())
    const total = width < 700 ? 8400 : 20000
    const dustShare = 0.1
    const portrait = height > width * 1.2
    const R = portrait ? Math.min(width * 0.42, height * 0.3) : Math.min(width * 0.3, height * 0.44, 470)
    const lift = height * 0.06 // keep the cloud clear of the caption at the bottom

    // Cluster centres on a tilted ring, so the cloud reads in depth as it turns.
    clusterCentres = clusters.map((_, i) => {
      const a = (i / clusters.length) * Math.PI * 2 + 0.4
      return new THREE.Vector3(Math.cos(a) * R, Math.sin(a * 2) * R * (portrait ? 0.9 : 0.22) + (i % 2 ? 1 : -1) * R * (portrait ? 0.45 : 0.14) + lift, Math.sin(a) * R * 0.6)
    })
    const weights = clusters.map((c) => c.items.length + 4)
    const wsum = weights.reduce((a, b) => a + b, 0)

    const cloud: { p: THREE.Vector3; color: THREE.Color; cluster: number }[] = []
    nodes = []
    const nodeIndex: number[] = []
    clusters.forEach((c, ci) => {
      const n = Math.round(((total * (1 - dustShare)) * weights[ci]) / wsum)
      const sigma = R * 0.15
      const base = new THREE.Color(c.color)
      // Labelled nodes first: one per item, spread on a loose shell around the centre.
      c.items.forEach((_, k) => {
        const u = (k + 0.5) / c.items.length
        const phi = Math.acos(1 - 2 * u)
        const th = k * 2.39996
        const r = sigma * (1.3 + rand() * 0.5)
        const p = clusterCentres[ci]
          .clone()
          .add(new THREE.Vector3(Math.sin(phi) * Math.cos(th) * r * 1.4, Math.cos(phi) * r, Math.sin(phi) * Math.sin(th) * r))
        nodes.push(p)
        nodeIndex.push(cloud.length)
        cloud.push({ p, color: base.clone().offsetHSL(0, 0, 0.12), cluster: ci })
      })
      for (let k = c.items.length; k < n; k++) {
        const p = clusterCentres[ci].clone().add(new THREE.Vector3(gauss() * sigma * 1.3, gauss() * sigma, gauss() * sigma))
        cloud.push({ p, color: base.clone().offsetHSL(0, 0, (rand() - 0.5) * 0.18), cluster: ci })
      }
    })
    const dust = new THREE.Color("#5d6684")
    while (cloud.length < total) {
      const p = new THREE.Vector3(gauss(), gauss() * 0.6, gauss() * 0.7).multiplyScalar(R * 0.8).setY(0).add(new THREE.Vector3(0, gauss() * R * 0.45 + lift, 0))
      cloud.push({ p, color: dust.clone(), cluster: -1 })
    }

    // Letters dissolve into clusters left -> right: sort name samples by x, cloud by cluster.
    const shuffled = name.slice()
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1))
      ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
    }
    const nameCount = Math.min(shuffled.length, Math.round(total * 0.9))
    const picked = shuffled.slice(0, nameCount).sort((a, b) => a.x - b.x)
    const order = cloud.map((_, i) => i).sort((a, b) => {
      const ca = cloud[a].cluster < 0 ? 99 : cloud[a].cluster
      const cb = cloud[b].cluster < 0 ? 99 : cloud[b].cluster
      return ca - cb || a - b
    })

    const pos = new Float32Array(total * 3)
    const aCloud = new Float32Array(total * 3)
    const aStart = new Float32Array(total * 3)
    const aNameColor = new Float32Array(total * 3)
    const aCloudColor = new Float32Array(total * 3)
    const aSeed = new Float32Array(total)
    const aSize = new Float32Array(total)
    const aKind = new Float32Array(total)
    const ink = new THREE.Color("#e9ecf5")
    const blue = new THREE.Color("#5674ff")
    const faint = new THREE.Color("#3a4260")
    const nodeSet = new Set(nodeIndex)

    order.forEach((ci, i) => {
      const c = cloud[ci]
      const s = picked[i]
      let x: number, y: number, z: number, col: THREE.Color
      if (s && c.cluster >= 0) {
        x = s.x - width / 2
        y = height / 2 - s.y
        z = (rand() - 0.5) * 8
        col = s.accent ? blue : ink
      } else {
        // Ambient dust around the name: faint, deep, wide.
        x = (rand() - 0.5) * width * 1.3
        y = (rand() - 0.5) * height * 1.1
        z = -200 - rand() * 900
        col = faint
      }
      pos.set([x, y, z], i * 3)
      aCloud.set([c.p.x, c.p.y, c.p.z], i * 3)
      // Intro: fly in from a deep, wide field.
      aStart.set([(rand() - 0.5) * width * 2.2, (rand() - 0.5) * height * 2.2, -600 - rand() * 2200], i * 3)
      aNameColor.set([col.r, col.g, col.b], i * 3)
      aCloudColor.set([c.color.r, c.color.g, c.color.b], i * 3)
      aSeed[i] = rand()
      const isNode = nodeSet.has(ci)
      aKind[i] = isNode ? 1 : 0
      aSize[i] = isNode ? 7 : s ? 1.25 + rand() * 0.7 : 1.1 + rand() * 0.8
    })

    // Free the previous build's GPU buffers; three.js re-uploads the new attributes on the next render.
    geometry.dispose()
    geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3))
    geometry.setAttribute("aCloud", new THREE.BufferAttribute(aCloud, 3))
    geometry.setAttribute("aStart", new THREE.BufferAttribute(aStart, 3))
    geometry.setAttribute("aNameColor", new THREE.BufferAttribute(aNameColor, 3))
    geometry.setAttribute("aCloudColor", new THREE.BufferAttribute(aCloudColor, 3))
    geometry.setAttribute("aSeed", new THREE.BufferAttribute(aSeed, 1))
    geometry.setAttribute("aSize", new THREE.BufferAttribute(aSize, 1))
    geometry.setAttribute("aKind", new THREE.BufferAttribute(aKind, 1))
    if (!raf) render()
  }

  const m4 = new THREE.Matrix4()
  const e = new THREE.Euler()
  const v = new THREE.Vector3()
  const project = (p: THREE.Vector3) => {
    v.copy(p).applyMatrix3(uniforms.uRot.value)
    const z = v.z
    v.project(camera)
    return { x: (v.x * 0.5 + 0.5) * width, y: (0.5 - v.y * 0.5) * height, z }
  }

  function render() {
    const now = performance.now()
    const dt = Math.min((now - last) / 1000, 0.05)
    last = now
    elapsed += dt
    const t = elapsed
    uniforms.uTime.value = t
    if (started) uniforms.uIntro.value = Math.min(1, (performance.now() - introStart) / 2600)
    morph += (morphTarget - morph) * (1 - Math.exp(-dt * 7))
    uniforms.uMorph.value = morph
    lens += (lensTarget - lens) * (1 - Math.exp(-dt * 6))
    uniforms.uLens.value = lens
    uniforms.uMouse.value.set(mouse.x, mouse.y, 0)

    // Cloud orientation: slow auto-turn + drag; the whole stage tilts gently with the cursor.
    yaw += dt * 0.09
    tiltX += (tilt.y * 0.12 - tiltX) * (1 - Math.exp(-dt * 3))
    tiltY += (tilt.x * 0.18 - tiltY) * (1 - Math.exp(-dt * 3))
    e.set(pitch + dragPitch + tiltX * 2, yaw + dragYaw + tiltY * 2, 0, "YXZ")
    uniforms.uRot.value.setFromMatrix4(m4.makeRotationFromEuler(e))
    points.rotation.set(-tiltX * (1 - morph) * 0.5, tiltY * (1 - morph) * 0.5, 0)

    renderer.render(scene, camera)
    if (morph > 0.02) onLabels(clusterCentres.map(project), nodes.map(project))
    raf = visible ? requestAnimationFrame(render) : 0
  }

  return {
    build,
    start() {
      if (started) return
      started = true
      introStart = performance.now()
    },
    /** 0 = name, 1 = cloud. */
    setMorph(p: number) {
      morphTarget = p
    },
    /** Pointer in canvas CSS px; `inside` false when it leaves the hero. */
    pointer(x: number, y: number, inside: boolean) {
      mouse.set(x - width / 2, height / 2 - y)
      tilt.set(x / width - 0.5, y / height - 0.5)
      lensTarget = inside ? 1 : 0
    },
    drag(dx: number, dy: number) {
      dragYaw += dx * 0.006
      dragPitch = Math.max(-0.6, Math.min(0.6, dragPitch + dy * 0.004))
    },
    setVisible(v: boolean) {
      visible = v
      if (v && !raf) {
        last = performance.now()
        render()
      }
    },
    dispose() {
      cancelAnimationFrame(raf)
      raf = 0
      geometry.dispose()
      material.dispose()
      renderer.dispose()
    },
  }
}

export type Constellation = NonNullable<ReturnType<typeof createConstellation>>
