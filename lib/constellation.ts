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
type Projection = { x: number; y: number; z: number }
export type LabelSink = (clusters: Projection[], nodes: Projection[], zoom: number) => void

const vertex = /* glsl */ `
uniform float uTime, uIntro, uMorph, uPR, uCamZ, uLens, uLensR, uZoom;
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
  gl_PointSize = min(size * (1.0 + f * 1.6 + (1.0 - ki) * 1.2) * uPR * depth, (14.0 + 18.0 * uZoom) * uPR);

  vColor = mix(aNameColor, aCloudColor, km);
  vColor = mix(vColor, vec3(0.55, 0.65, 1.0), clamp(f * 1.4, 0.0, 1.0));
  // Soften particles as the camera passes through them.
  vKind = aKind * km;
  vColor *= mix(1.0, 0.55, smoothstep(3.0, 18.0, depth) * uZoom);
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
    uZoom: { value: 0 },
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

  // Share the point shader and attributes so every edge follows its two
  // particles exactly, including the small, independent drift of each dot.
  const edges = new THREE.BufferGeometry()
  const wire = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: vertex,
    fragmentShader: `
      uniform float uMorph, uZoom;
      varying vec3 vColor;
      void main() {
        float fade = smoothstep(.86, 1., uMorph) * (1. - smoothstep(.31, .68, uZoom));
        gl_FragColor = vec4(mix(vColor, vec3(.53, .69, 1.), .55), .39 * fade);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  const links = new THREE.LineSegments(edges, wire)
  links.frustumCulled = false
  scene.add(links)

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
    focus = -1,
    zoom = 0,
    destination = 0,
    dragYaw = 0,
    dragPitch = 0,
    tiltX = 0,
    tiltY = 0
  const mouse = new THREE.Vector2(9999, 9999)
  const tilt = new THREE.Vector2()
  let clusterCentres: THREE.Vector3[] = []
  let nodes: THREE.Vector3[] = []
  let manual = false
  let radius = 1
  const target = new THREE.Vector3()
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

    // A single tilted, irregular ribbon. Depth offsets create parallax while orbiting.
    const narrow = width < 740 || height > width
    const layout = narrow
      ? [[-.135,.223,.19], [.18,.096,-.25], [-.17,-.042,.31], [.09,-.172,-.1]]
      : [[-.66,-.04,.23], [-.115,.36,-.32], [.035,-.295,.29], [.655,.15,-.1]]
    const extent = Math.min(width * .36, height * .63, 600)
    radius = narrow ? Math.min(width * .079, height * .057) : extent * .128
    clusterCentres = layout.map(([x, y, z]) => new THREE.Vector3(
      x * (narrow ? width : extent), y * (narrow ? height : extent * .76) + lift, z * R,
    ))
    nodes = []
    const weights = clusters.map((c) => c.items.length + 4)
    const wsum = weights.reduce((a, b) => a + b, 0)

    const cloud: { p: THREE.Vector3; color: THREE.Color; cluster: number }[] = []
    const axis = new THREE.Vector3(0, 0, 1)
    const nodeIndex: number[] = []
    clusters.forEach((c, ci) => {
      const n = Math.round(((total * (1 - dustShare)) * weights[ci]) / wsum)
      const sigma = radius
      const base = new THREE.Color(c.color)
      // Labelled nodes first: one per item, spread on a loose shell around the centre.
      c.items.forEach((_, k) => {
        const angle = k * 2.39996 + ci * 1.4
        const p = clusterCentres[ci].clone().add(new THREE.Vector3(
          Math.cos(angle) * sigma * 1.8, Math.sin(angle) * sigma * 1.32, (rand() - .5) * sigma * 2,
        ))
        nodes.push(p)
        nodeIndex.push(cloud.length)
        cloud.push({ p, color: base.clone().offsetHSL(0, 0, 0.12), cluster: ci })
      })
      for (let k = c.items.length; k < n; k++) {
        // Interleave soft outer halos and strands between neighbouring embeddings.
        const bridge = rand() < .18
        const p = clusterCentres[ci].clone()
        const spread = bridge ? .68 : rand() < .23 ? 1.85 : .89
        if (bridge) {
          const next = ci === 0 ? 1 : ci === 3 ? 2 : rand() < .5 ? ci - 1 : ci + 1
          p.lerp(clusterCentres[next], rand())
        }
        const offset = new THREE.Vector3(gauss() * 1.48, gauss() * .78, gauss() * 1.42)
        offset.applyAxisAngle(axis, [.38, -.18, .17, .53][ci])
        p.addScaledVector(offset, sigma * spread)
        const color = base.clone().offsetHSL(0, 0, (rand() - .5) * .2)
        if (bridge || spread > 1) color.multiplyScalar(.48)
        cloud.push({ p, color, cluster: ci })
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
    edges.dispose()
    geometry.dispose()
    geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3))
    geometry.setAttribute("aCloud", new THREE.BufferAttribute(aCloud, 3))
    geometry.setAttribute("aStart", new THREE.BufferAttribute(aStart, 3))
    geometry.setAttribute("aNameColor", new THREE.BufferAttribute(aNameColor, 3))
    geometry.setAttribute("aCloudColor", new THREE.BufferAttribute(aCloudColor, 3))
    geometry.setAttribute("aSeed", new THREE.BufferAttribute(aSeed, 1))
    geometry.setAttribute("aSize", new THREE.BufferAttribute(aSize, 1))
    geometry.setAttribute("aKind", new THREE.BufferAttribute(aKind, 1))
    // Build a sparse nearest-neighbour graph once per layout, never per frame.
    const samples = order.map((_, i) => i).filter(i =>
      aKind[i] || (cloud[order[i]].cluster >= 0 && i % Math.ceil(total / 122) === 0))
    const indices: number[] = []
    const at = (i: number) => cloud[order[i]].p
    for (const i of samples) {
      const nearest = samples.filter(j => j !== i)
        .sort((a, b) => at(i).distanceToSquared(at(a)) - at(i).distanceToSquared(at(b)))
      for (const j of nearest.slice(0, 3)) {
        if (i < j && at(i).distanceTo(at(j)) < radius * 2.25) indices.push(i, j)
      }
    }
    for (const [name, attribute] of Object.entries(geometry.attributes)) edges.setAttribute(name, attribute)
    edges.setIndex(indices)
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
    const delta = (now - last) / 1000
    const dt = Math.min(delta, 0.05)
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
    const yaw = Math.sin(t * 0.21) * 0.21
    tiltX += (tilt.y * 0.12 - tiltX) * (1 - Math.exp(-dt * 3))
    tiltY += (tilt.x * 0.18 - tiltY) * (1 - Math.exp(-dt * 3))
    e.set(dragPitch + tiltX, yaw + dragYaw + tiltY, 0, "YXZ")
    uniforms.uRot.value.setFromMatrix4(m4.makeRotationFromEuler(e))
    points.rotation.set(-tiltX * (1 - morph) * 0.5, tiltY * (1 - morph) * 0.5, 0)

    // Exponential distance makes each part of the flight cover a similar
    // change in apparent scale. Start by framing the target, then cross its core.
    const previous = zoom
    // Wheel and pinch set an absolute depth. Damping only settles the last
    // input, so a pause anywhere on the path holds that view indefinitely.
    if (manual) {
      zoom = THREE.MathUtils.damp(zoom, destination, 12, dt)
      if (Math.abs(destination - zoom) < .0005) zoom = destination
    } else {
      const step = dt / (destination ? 2.55 : 1.65)
      zoom = THREE.MathUtils.clamp(zoom + (destination ? step : -step), 0, 1)
    }
    uniforms.uZoom.value = zoom
    if (clusterCentres[focus]) {
      target.copy(clusterCentres[focus]).applyMatrix3(uniforms.uRot.value)
      const home = uniforms.uCamZ.value
      const gap = home - target.z
      const k = .55 * zoom + .45 * THREE.MathUtils.smootherstep(zoom, 0, 1)
      const remaining = Math.pow(radius * .65 / gap, k)
      const pan = 1 - remaining * (1 - THREE.MathUtils.smootherstep(zoom, 0, .72))
      camera.position.set(target.x * pan, target.y * pan, target.z + gap * remaining)
    }
    links.visible = morph > .86 && zoom < .68
    links.rotation.copy(points.rotation)
    renderer.render(scene, camera)
    if (morph > .02 || zoom !== previous) {
      onLabels(zoom < .32 ? clusterCentres.map(project) : [], zoom < .32 ? nodes.map(project) : [], zoom)
    }
    raf = visible ? requestAnimationFrame(render) : 0
  }

  return {
    build,
    start() {
      if (started) return
      started = true
      introStart = performance.now()
    },
    focus(index: number) {
      if (index >= 0) focus = index
      manual = false
      destination = index >= 0 ? 1 : 0
    },
    scrub(index: number, amount: number) {
      if (index >= 0) focus = index
      destination = THREE.MathUtils.clamp((manual ? destination : zoom) + amount, 0, 1)
      manual = true
      return destination
    },
    isZoomed() { return zoom > 0 },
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
      dragYaw = THREE.MathUtils.clamp(dragYaw + dx * 0.003, -0.26, 0.26)
      dragPitch = Math.max(-0.24, Math.min(0.24, dragPitch + dy * 0.004))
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
      edges.dispose()
      wire.dispose()
      geometry.dispose()
      material.dispose()
      renderer.dispose()
    },
  }
}

export type Constellation = NonNullable<ReturnType<typeof createConstellation>>
