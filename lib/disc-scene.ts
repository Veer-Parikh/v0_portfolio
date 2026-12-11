import * as THREE from "three"
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js"
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js"
import { releases } from "./discs"
import { clamp01, easeOut } from "@/lib/path-morph"

/*
 * CD collection: jewel cases with printed discs, arranged in four layouts
 * (skewed, wave, shelf, arc). Switching layout flies every case out and back in;
 * selecting one clears the stage, brings it forward, swings the lid open and lets
 * you turn it to see the iridescent underside of the disc.
 */

export type Layout = "skewed" | "wave" | "shelf" | "arc"
export const LAYOUTS: Layout[] = ["skewed", "wave", "shelf", "arc"]

const COUNT = releases.length * 3
const middle = Math.floor(releases.length / 2)
const slotIndex = (slot: number) => ((Math.round(slot) % COUNT) + COUNT) % COUNT
const W = 1.42,
  H = 1.25,
  D = 0.105
const DISC_R = 0.6
const DISC_X = 0.055

type Pose = { p: THREE.Vector3; q: THREE.Quaternion; s: number }
type Route = "settled" | "swap" | "away" | "return" | "focus" | "unfocus"
type Case = {
  root: THREE.Group
  body: THREE.Group
  disc: THREE.Group
  discMesh: THREE.Mesh
  lid: THREE.Group
  cover: THREE.Mesh | null
  hit: THREE.Mesh
  project: number
  route: Route
  start: number
  delay: number
  from: Pose
  out: THREE.Vector3
  spin: THREE.Vector3
  hover: number
  lid01: number
  pose: Pose
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const easeIn = (t: number) => t * t * t
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const wrap = (v: number, n: number) => ((((v + n / 2) % n) + n) % n) - n / 2
const euler = new THREE.Euler()
const fromEuler = (x: number, y: number, z: number, q = new THREE.Quaternion()) =>
  q.setFromEuler(euler.set(x, y, z, "YXZ"))
const pose = (): Pose => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1 })
const copyPose = (a: Pose, b: Pose) => (a.p.copy(b.p), a.q.copy(b.q), (a.s = b.s), a)

// ---------- Printed artwork -------------------------------------------------------

function loadImage(src: string) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

function paintLabel(ctx: CanvasRenderingContext2D, i: number, art: HTMLImageElement | null) {
  const r = releases[i],
    S = ctx.canvas.width,
    c = S / 2
  ctx.clearRect(0, 0, S, S)
  ctx.save()
  ctx.beginPath()
  ctx.arc(c, c, c, 0, Math.PI * 2)
  ctx.clip()
  ctx.fillStyle = r.colors[0]
  ctx.fillRect(0, 0, S, S)
  if (art) {
    const scale = (S * 1.16) / Math.min(art.naturalWidth, art.naturalHeight)
    const width = art.naturalWidth * scale
    const height = art.naturalHeight * scale
    ctx.drawImage(art, (S - width) / 2, S * 0.44 - height / 2, width, height)
  }
  const shade = ctx.createRadialGradient(c, c, S * 0.1, c, c, c)
  shade.addColorStop(0.55, "rgba(0,0,0,0)")
  shade.addColorStop(1, "rgba(0,0,0,0.28)")
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, S, S)
  // Title block, set like a pressing.
  ctx.textAlign = "center"
  ctx.fillStyle = r.colors[2]
  ctx.font = `400 ${r.title.length > 12 ? 74 : 96}px "Instrument Serif", Georgia, serif`
  ctx.fillText(r.title, c, S * 0.76, S * 0.62)
  ctx.font = `500 20px "Geist Mono", monospace`
  ctx.fillText(r.category.toUpperCase(), c, S * 0.81, S * 0.6)
  // Rim text.
  ctx.font = `500 19px "Geist Mono", monospace`
  ctx.fillStyle = r.colors[2]
  const rim = `VEER PARIKH  ·  VP-0${i + 1}  ·  ${r.tools.join("  /  ").toUpperCase()}  ·  `
  const step = (Math.PI * 1.55) / rim.length
  for (let k = 0; k < rim.length; k++) {
    const a = -Math.PI * 1.27 + k * step
    ctx.save()
    ctx.translate(c + Math.cos(a) * S * 0.455, c + Math.sin(a) * S * 0.455)
    ctx.rotate(a + Math.PI / 2)
    ctx.fillText(rim[k], 0, 0)
    ctx.restore()
  }
  // Clear plastic hub and the punched centre.
  ctx.globalCompositeOperation = "destination-out"
  ctx.beginPath()
  ctx.arc(c, c, S * 0.165, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalCompositeOperation = "source-over"
  ctx.fillStyle = "rgba(205, 214, 228, 0.32)"
  ctx.beginPath()
  ctx.arc(c, c, S * 0.165, 0, Math.PI * 2)
  ctx.arc(c, c, S * 0.075, 0, Math.PI * 2, true)
  ctx.fill()
  ctx.strokeStyle = "rgba(235, 240, 250, 0.55)"
  ctx.lineWidth = 3
  for (const rr of [0.165, 0.118, 0.075]) {
    ctx.beginPath()
    ctx.arc(c, c, S * rr, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()
}

function paintUnderside(ctx: CanvasRenderingContext2D) {
  const S = ctx.canvas.width,
    c = S / 2
  ctx.clearRect(0, 0, S, S)
  ctx.save()
  ctx.beginPath()
  ctx.arc(c, c, c, 0, Math.PI * 2)
  ctx.arc(c, c, S * 0.075, 0, Math.PI * 2, true)
  ctx.clip("evenodd")
  const g = ctx.createRadialGradient(c, c, 0, c, c, c)
  g.addColorStop(0, "#9aa0aa")
  g.addColorStop(0.2, "#c9ced6")
  g.addColorStop(0.5, "#e8ebf0")
  g.addColorStop(1, "#bfc4cc")
  ctx.fillStyle = g
  ctx.fillRect(0, 0, S, S)
  for (let r = 0.17; r < 0.5; r += 0.004) {
    ctx.strokeStyle = `rgba(255,255,255,${0.04 + Math.random() * 0.05})`
    ctx.beginPath()
    ctx.arc(c, c, S * r, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.fillStyle = "rgba(190, 200, 214, 0.5)"
  ctx.beginPath()
  ctx.arc(c, c, S * 0.165, 0, Math.PI * 2)
  ctx.arc(c, c, S * 0.075, 0, Math.PI * 2, true)
  ctx.fill("evenodd")
  ctx.restore()
}

function paintSpine(ctx: CanvasRenderingContext2D, i: number) {
  const r = releases[i],
    w = ctx.canvas.width,
    h = ctx.canvas.height
  ctx.fillStyle = "#0d0e12"
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = r.colors[0]
  ctx.fillRect(0, 0, w, h * 0.12)
  ctx.save()
  ctx.translate(w / 2, h * 0.17)
  ctx.rotate(Math.PI / 2)
  ctx.fillStyle = "#eef0f5"
  ctx.font = `400 ${w * 0.62}px "Instrument Serif", Georgia, serif`
  ctx.textBaseline = "middle"
  ctx.fillText(r.title, 0, 0, h * 0.6)
  ctx.fillStyle = r.colors[1] === "#1e4637" || r.colors[1] === "#372464" ? r.colors[2] : r.colors[1]
  ctx.font = `500 ${w * 0.26}px "Geist Mono", monospace`
  ctx.fillText(r.category.toUpperCase(), h * 0.62, 0, h * 0.2)
  ctx.restore()
  ctx.fillStyle = "#9ea6b8"
  ctx.font = `500 ${w * 0.3}px "Geist Mono", monospace`
  ctx.textAlign = "center"
  ctx.fillText("0" + (i + 1), w / 2, h * 0.965)
}

// Printed insert for the opened lid's left panel: the project's website art, cover-fit.
function paintCover(ctx: CanvasRenderingContext2D, i: number, art: HTMLImageElement | null) {
  const r = releases[i],
    w = ctx.canvas.width,
    h = ctx.canvas.height
  ctx.clearRect(0, 0, w, h)
  ctx.fillStyle = r.colors[0]
  ctx.fillRect(0, 0, w, h)
  if (art) {
    const scale = Math.max(w / art.naturalWidth, h / art.naturalHeight)
    const dw = art.naturalWidth * scale,
      dh = art.naturalHeight * scale
    ctx.drawImage(art, (w - dw) / 2, (h - dh) / 2, dw, dh)
  }
  ctx.strokeStyle = "rgba(238, 240, 245, 0.32)"
  ctx.lineWidth = 4
  ctx.strokeRect(10, 10, w - 20, h - 20)
}

// ---------- Scene -----------------------------------------------------------------

export type DiscSceneEvents = {
  onHover: (project: number | null) => void
  onCenter: (project: number) => void
  onFocus: (project: number | null) => void
}

export function createDiscScene(canvas: HTMLCanvasElement, events: DiscSceneEvents) {
  let renderer: THREE.WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" })
  } catch {
    return null
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
  renderer.setClearColor(0x000000, 0)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05

  const scene = new THREE.Scene()
  const pmrem = new THREE.PMREMGenerator(renderer)
  const envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environment = envMap
  scene.environmentIntensity = 0.85
  const key = new THREE.DirectionalLight(0xffffff, 1.6)
  key.position.set(-3, 4, 6)
  scene.add(key, new THREE.AmbientLight(0x8090b0, 0.25))

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100)
  const camTarget = new THREE.Vector3(0, 0, 9)
  camera.position.copy(camTarget)

  // Shared geometry and materials.
  const trayGeo = new RoundedBoxGeometry(W, H, D * 0.62, 3, 0.018)
  const lidGeo = new RoundedBoxGeometry(W - 0.012, H, 0.024, 3, 0.01)
  const railV = new THREE.BoxGeometry(0.035, H, 0.03)
  const railH = new THREE.BoxGeometry(W - 0.012, 0.03, 0.03)
  const discGeo = new THREE.CylinderGeometry(DISC_R, DISC_R, 0.012, 96, 1, false)
  discGeo.rotateX(Math.PI / 2)
  const hubGeo = new THREE.CylinderGeometry(0.17, 0.19, 0.03, 48)
  hubGeo.rotateX(Math.PI / 2)
  const stripGeo = new THREE.PlaneGeometry(0.105, H - 0.05)
  const edgeGeo = new THREE.PlaneGeometry(D * 0.92, H - 0.03)
  const coverGeo = new THREE.PlaneGeometry(W - 0.12, H - 0.12)
  const hitGeo = new THREE.BoxGeometry(W, H, D * 1.4)

  const trayMat = new THREE.MeshPhysicalMaterial({
    color: 0x14171c,
    roughness: 0.22,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0.78,
  })
  const lidMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.03,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    transparent: true,
    opacity: 0.13,
    envMapIntensity: 1.8,
    depthWrite: false,
  })
  const railMat = new THREE.MeshPhysicalMaterial({
    color: 0xdfe6f0,
    roughness: 0.06,
    clearcoat: 1,
    transparent: true,
    opacity: 0.42,
    envMapIntensity: 2,
    depthWrite: false,
  })
  const hubMat = new THREE.MeshStandardMaterial({ color: 0x202329, roughness: 0.4, metalness: 0.2 })
  const discEdgeMat = new THREE.MeshStandardMaterial({ color: 0xc8ced8, roughness: 0.2, metalness: 1 })
  const hitMat = new THREE.MeshBasicMaterial({ visible: false })

  const texCanvas = (w: number, h: number) => {
    const c = document.createElement("canvas")
    c.width = w
    c.height = h
    return c
  }
  const makeTexture = (c: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    return t
  }
  const underCanvas = texCanvas(512, 512)
  paintUnderside(underCanvas.getContext("2d")!)
  const underTex = makeTexture(underCanvas)
  const underMat = new THREE.MeshPhysicalMaterial({
    map: underTex,
    metalness: 1,
    roughness: 0.16,
    iridescence: 1,
    iridescenceIOR: 1.7,
    iridescenceThicknessMinimum: 180,
    iridescenceThicknessMaximum: 820,
    transparent: true,
    alphaTest: 0.02,
  })

  const art = releases.map((_, i) => {
    const label = texCanvas(1024, 1024),
      spine = texCanvas(96, 1024),
      cover = texCanvas(512, 450)
    const labelTex = makeTexture(label),
      spineTex = makeTexture(spine),
      coverTex = makeTexture(cover)
    // Cylinder caps map UVs a quarter turn off: rotate so the pressing reads upright at rest.
    labelTex.center.set(0.5, 0.5)
    labelTex.rotation = Math.PI / 2
    const paint = (img: HTMLImageElement | null, site: HTMLImageElement | null) => {
      paintLabel(label.getContext("2d")!, i, img)
      paintSpine(spine.getContext("2d")!, i)
      paintCover(cover.getContext("2d")!, i, site)
      labelTex.needsUpdate = spineTex.needsUpdate = coverTex.needsUpdate = true
    }
    paint(null, null)
    Promise.all([
      loadImage(releases[i].art),
      releases[i].site ? loadImage(releases[i].site!) : Promise.resolve(null),
      document.fonts?.load('400 64px "Instrument Serif"').catch(() => null),
      document.fonts?.load('500 20px "Geist Mono"').catch(() => null),
    ]).then(([img, site]) => {
      if (!disposed) {
        paint(img, site)
        schedule()
      }
    })
    return {
      labelTex,
      coverTex,
      spineTex,
      label: new THREE.MeshPhysicalMaterial({
        map: labelTex,
        roughness: 0.32,
        metalness: 0.05,
        clearcoat: 0.4,
        transparent: true,
        alphaTest: 0.02,
      }),
      spine: new THREE.MeshStandardMaterial({ map: spineTex, roughness: 0.5 }),
    }
  })

  function buildCase(j: number): Case {
    const project = j % releases.length
    const root = new THREE.Group()
    const body = new THREE.Group()
    root.add(body)
    const tray = new THREE.Mesh(trayGeo, trayMat)
    tray.position.z = -D / 2 + (D * 0.62) / 2
    body.add(tray)
    const hub = new THREE.Mesh(hubGeo, hubMat)
    hub.position.set(DISC_X, 0, -D / 2 + D * 0.62 + 0.004)
    body.add(hub)
    const strip = new THREE.Mesh(stripGeo, art[project].spine)
    strip.position.set(-W / 2 + 0.075, 0, -D / 2 + D * 0.62 + 0.002)
    body.add(strip)
    const edge = new THREE.Mesh(edgeGeo, art[project].spine)
    edge.rotation.y = -Math.PI / 2
    edge.position.set(-W / 2 - 0.002, 0, 0)
    body.add(edge)

    const disc = new THREE.Group()
    disc.position.set(DISC_X, 0, -D / 2 + D * 0.62 + 0.022)
    const discMesh = new THREE.Mesh(discGeo, [discEdgeMat, art[project].label, underMat])
    disc.add(discMesh)
    body.add(disc)

    const lid = new THREE.Group()
    lid.position.set(-W / 2, 0, D / 2 - 0.012)
    const lidPanel = new THREE.Mesh(lidGeo, lidMat)
    lidPanel.position.x = W / 2
    lidPanel.renderOrder = 2
    lid.add(lidPanel)
    for (const [geo, x, y] of [
      [railV, 0.02, 0],
      [railV, W - 0.02, 0],
      [railH, W / 2, H / 2 - 0.015],
      [railH, W / 2, -H / 2 + 0.015],
    ] as const) {
      const rail = new THREE.Mesh(geo, railMat)
      rail.position.set(x, y, -0.004)
      rail.renderOrder = 3
      lid.add(rail)
    }
    let cover: THREE.Mesh | null = null
    if (releases[project].site) {
      cover = new THREE.Mesh(
        coverGeo,
        new THREE.MeshStandardMaterial({
          map: art[project].coverTex,
          roughness: 0.5,
          metalness: 0,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        }),
      )
      cover.position.set(W / 2, 0, -0.016)
      cover.rotation.y = Math.PI
      cover.visible = false
      lid.add(cover)
    }
    body.add(lid)

    const hit = new THREE.Mesh(hitGeo, hitMat)
    hit.userData.index = j
    root.add(hit)
    scene.add(root)
    return {
      root,
      body,
      disc,
      discMesh,
      lid,
      cover,
      hit,
      project,
      route: "settled",
      start: 0,
      delay: 0,
      from: pose(),
      out: new THREE.Vector3(),
      spin: new THREE.Vector3(),
      hover: 0,
      lid01: 0,
      pose: pose(),
    }
  }
  const cases = Array.from({ length: COUNT }, (_, j) => buildCase(j))

  // ---------- Layouts ----------------------------------------------------------------

  let layout: Layout = "shelf"
  let offset = middle,
    offsetTarget = middle,
    clock = 0
  const tmpQ = new THREE.Quaternion(),
    tmpV = new THREE.Vector3()
  const waveAxis = new THREE.Vector3(0.62, -0.74, -0.26).normalize()
  const wavePerp = new THREE.Vector3(0.74, 0.62, 0).normalize()
  let aspect = 16 / 9

  function layoutPose(j: number, which: Layout, out: Pose) {
    const k = wrap(j - offset, COUNT)
    const narrow = aspect < 1.1 ? 0.72 : 1
    out.s = 1
    if (which === "skewed") {
      out.p.set(k * 0.48 * narrow + 0.15, k * 0.36 - 0.15, -k * 0.744)
      fromEuler(0.16, -0.62, 0.04, out.q)
      out.s = smooth(8.5, 6.5, Math.abs(k))
    } else if (which === "wave") {
      const phase = k * 0.62
      out.p.copy(waveAxis).multiplyScalar(k * 0.6 * narrow).addScaledVector(wavePerp, Math.sin(phase) * 0.34)
      out.p.x += 0.55 * narrow
      fromEuler(0.1, -0.35, 0.1, out.q)
      out.q.premultiply(tmpQ.setFromAxisAngle(waveAxis, Math.sin(phase) * 0.85))
      out.s = 0.92 * smooth(9.5, 7.5, Math.abs(k))
    } else if (which === "shelf") {
      // Face the printed spine towards the viewer and fan the outer covers inward.
      out.p.set(k * 0.68, -0.08, -Math.min(Math.abs(k), 3) * 0.075)
      fromEuler(0, Math.PI / 2 + Math.tanh(k / 2) * 0.14, 0, out.q)
      out.s = 1.32 * smooth(9, 7, Math.abs(k))
    } else {
      const a = k * 0.3,
        R = 4.4
      out.p.set(Math.sin(a) * R * narrow, -0.4 + Math.sin(a) * 0.9 + (1 - Math.cos(a)) * 0.6, (1 - Math.cos(a)) * R * 0.75 - 0.9)
      fromEuler(0.1 - Math.sin(a) * 0.12, -a * 1.05, -0.04 - Math.sin(a) * 0.08, out.q)
      out.s = smooth(6.4, 5, Math.abs(k))
    }
    if (which !== "shelf") out.s *= 1.12
    // Hover: pull the case towards you (or up off the shelf).
    const c = cases[j]
    if (c.hover > 0.001) {
      if (which === "shelf") out.p.y += c.hover * 0.42
      else out.p.add(tmpV.set(0, 0, 0.28).applyQuaternion(out.q).multiplyScalar(c.hover))
    }
    return out
  }
  const cameraFor = (which: Layout) =>
    which === "shelf"
      ? new THREE.Vector3(0, 0.04, THREE.MathUtils.clamp(10.8 / aspect, 4.2, 6.8))
      : which === "arc"
        ? new THREE.Vector3(0, 0.5, aspect < 1.1 ? 11 : 8.4)
        : new THREE.Vector3(0, 0, aspect < 1.1 ? 12 : 9)

  // ---------- Focus (detail) state ---------------------------------------------------

  let focused: number | null = null
  let focusAt = 0
  const orbit = { yaw: 0.32, pitch: -0.08, vy: 0, vp: 0 }
  const detailPose = (out: Pose, lid: number) => {
    const scale = aspect < 1.1 ? 0.95 : 1.28
    out.p.set(aspect < 1.1 ? 0 : -0.65, aspect < 1.1 ? 0.65 : 0.02, 2.4)
    fromEuler(orbit.pitch, orbit.yaw, 0, out.q)
    // Keep the midpoint between the opened lid and tray on the inspection axis.
    const hingeAngle = lid * 2.98
    tmpV.set(W * (Math.cos(hingeAngle) - 1) / 4, 0, W * Math.sin(hingeAngle) / 4)
    out.p.addScaledVector(tmpV.applyQuaternion(out.q), -scale)
    out.s = scale
    return out
  }

  // ---------- Animation --------------------------------------------------------------

  const target = pose(),
    scratch = pose()
  function lerpPose(a: Pose, b: Pose, t: number, out: Pose) {
    out.p.lerpVectors(a.p, b.p, t)
    out.q.slerpQuaternions(a.q, b.q, t)
    out.s = a.s + (b.s - a.s) * t
    return out
  }
  function flight(base: Pose, dir: THREE.Vector3, spin: THREE.Vector3, amount: number, out: Pose) {
    out.p.copy(base.p).addScaledVector(dir, amount * 9)
    out.q.copy(base.q).multiply(fromEuler(spin.x * amount, spin.y * amount, spin.z * amount, tmpQ))
    out.s = base.s
    return out
  }
  function launch(c: Case, route: Route, delay: number) {
    copyPose(c.from, c.pose)
    c.route = route
    c.start = clock
    c.delay = delay
    const side = c.pose.p.x >= 0 ? 1 : -1
    c.out
      .set(side * (0.6 + Math.random() * 0.6), 0.3 + Math.random() * 0.7, 0.4 + Math.random() * 0.8)
      .normalize()
    c.spin.set((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 2)
  }

  function step(dt: number) {
    clock += dt
    if (focused === null && hovered === null && drag === null) offsetTarget += dt * 0.16
    offset += (offsetTarget - offset) * (1 - Math.exp(-dt * 7))
    camera.position.lerp(focused === null ? cameraFor(layout) : cameraFor("skewed"), 1 - Math.exp(-dt * 3))
    camera.lookAt(0, 0, 0)

    if (focused !== null && !dragging) {
      orbit.yaw += orbit.vy * dt
      orbit.pitch = THREE.MathUtils.clamp(orbit.pitch + orbit.vp * dt, -Math.PI / 2, Math.PI / 2)
      orbit.vy *= Math.exp(-dt * 3)
      orbit.vp *= Math.exp(-dt * 3)
    }

    let busy = false
    cases.forEach((c, j) => {
      const isFocus = j === focused
      c.hover += ((hovered === j && focused === null ? 1 : 0) - c.hover) * (1 - Math.exp(-dt * 9))
      const lidTarget = isFocus && clock - focusAt > 0.85 ? 1 : 0
      c.lid01 += (lidTarget - c.lid01) * (1 - Math.exp(-dt * (lidTarget ? 3.2 : 6)))
      if (c.cover) {
        const cm = c.cover.material as THREE.MeshStandardMaterial
        cm.opacity = c.lid01
        c.cover.visible = c.lid01 > 0.02
      }
      layoutPose(j, layout, target)
      const t = clock - c.start - c.delay
      let visible = true
      switch (c.route) {
        case "settled":
          copyPose(c.pose, target)
          break
        case "swap": {
          const u = t / 1.3
          if (u <= 0) copyPose(c.pose, c.from)
          else if (u < 0.5) flight(c.from, c.out, c.spin, easeIn(u * 2), c.pose)
          else if (u < 1) flight(target, tmpV.copy(c.out).multiplyScalar(-1).setY(-c.out.y), c.spin, 1 - easeOut((u - 0.5) * 2), c.pose)
          else {
            copyPose(c.pose, target)
            c.route = "settled"
          }
          busy = true
          break
        }
        case "away": {
          const u = clamp01(t / 0.75)
          flight(c.from, c.out, c.spin, easeIn(u), c.pose)
          visible = u < 1
          if (u < 1) busy = true
          break
        }
        case "return": {
          const u = t / 0.95
          if (u <= 0) visible = false
          else if (u < 1) flight(target, c.out, c.spin, 1 - easeOut(u), c.pose)
          else {
            copyPose(c.pose, target)
            c.route = "settled"
          }
          busy = true
          break
        }
        case "focus": {
          const u = clamp01(t / 1.1)
          lerpPose(c.from, detailPose(scratch, c.lid01), ease(u), c.pose)
          busy = true
          break
        }
        case "unfocus": {
          // Hold centre stage while the lid closes, then fly home.
          const u = (t - 0.35) / 0.95
          if (u <= 0) detailPose(c.pose, c.lid01)
          else if (u < 1) lerpPose(c.from, target, ease(u), c.pose)
          else {
            copyPose(c.pose, target)
            c.route = "settled"
          }
          busy = true
          break
        }
      }
      if (c.route === "unfocus" && t - 0.35 <= 0) copyPose(c.from, c.pose)
      c.root.visible = visible && c.pose.s > 0.01
      c.root.position.copy(c.pose.p)
      c.root.quaternion.copy(c.pose.q)
      c.root.scale.setScalar(Math.max(0.0001, c.pose.s))
      c.lid.rotation.y = -c.lid01 * 2.98
      // The disc slides out on hover (or once the case is open) and spins.
      const slide = layout === "shelf" ? 0 : c.hover * 0.5
      c.disc.position.x = DISC_X + slide
      c.disc.position.z = -D / 2 + D * 0.62 + 0.022 + c.hover * 0.03
      if (!isFocus && c.hover > 0.01) c.discMesh.rotation.z -= dt * c.hover * 2.6
      else c.discMesh.rotation.z = wrap(c.discMesh.rotation.z, 2 * Math.PI) * Math.exp(-dt * 5)
    })
    return busy || Math.abs(offsetTarget - offset) > 0.0005
  }

  // ---------- Input -------------------------------------------------------------------

  const raycaster = new THREE.Raycaster()
  const ndc = new THREE.Vector2()
  let hovered: number | null = null,
    dragging = false,
    lastCenter = -1
  let drag: { id: number; x: number; y: number; lx: number; ly: number; moved: boolean; t: number; v: number } | null = null

  function pick(clientX: number, clientY: number) {
    const r = canvas.getBoundingClientRect()
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1)
    raycaster.setFromCamera(ndc, camera)
    const hits = raycaster.intersectObjects(
      cases.filter((c) => c.root.visible && c.route === "settled").map((c) => c.hit),
      false,
    )
    return hits.length ? (hits[0].object.userData.index as number) : null
  }
  function setHover(j: number | null) {
    if (hovered === j) return
    hovered = j
    canvas.style.cursor = j !== null ? "pointer" : focused !== null ? "grab" : "grab"
    events.onHover(j === null ? null : cases[j].project)
  }
  const stride = () => Math.max(80, Math.min(170, canvas.clientWidth * 0.11))

  const onDown = (e: PointerEvent) => {
    if (!e.isPrimary || e.button !== 0) return
    if (focused !== null) orbit.vy = orbit.vp = 0
    canvas.setPointerCapture(e.pointerId)
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, moved: false, t: e.timeStamp, v: 0 }
  }
  const onMove = (e: PointerEvent) => {
    if (drag && drag.id === e.pointerId) {
      const dx = e.clientX - drag.lx,
        dy = e.clientY - drag.ly
      if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) {
        // Let vertical touch swipes scroll the page.
        if (focused === null && e.pointerType === "touch" && Math.abs(e.clientY - drag.y) > Math.abs(e.clientX - drag.x)) {
          drag = null
          return
        }
        drag.moved = true
        dragging = true
        canvas.style.cursor = "grabbing"
        setHover(null)
      }
      if (drag.moved) {
        if (focused !== null) {
          orbit.yaw += dx * 0.009
          orbit.pitch = THREE.MathUtils.clamp(orbit.pitch + dy * 0.009, -Math.PI / 2, Math.PI / 2)
          const seconds = Math.max(8, e.timeStamp - drag.t) / 1000
          orbit.vy = THREE.MathUtils.clamp(dx * 0.003 / seconds, -3, 3)
          orbit.vp = THREE.MathUtils.clamp(dy * 0.003 / seconds, -3, 3)
        } else {
          const vel = -dx / stride()
          offsetTarget += vel
          drag.v = vel / Math.max(8, e.timeStamp - drag.t)
        }
        drag.t = e.timeStamp
      }
      drag.lx = e.clientX
      drag.ly = e.clientY
      schedule()
      return
    }
    if (focused === null && e.pointerType !== "touch") {
      setHover(pick(e.clientX, e.clientY))
      schedule()
    }
  }
  const onUp = (e: PointerEvent) => {
    if (!drag || drag.id !== e.pointerId) return
    const g = drag
    drag = null
    dragging = false
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId)
    canvas.style.cursor = "grab"
    if (e.type === "pointercancel" || e.timeStamp - g.t > 90) orbit.vy = orbit.vp = 0
    if (e.type === "pointercancel") return
    if (g.moved) {
      if (focused === null) offsetTarget = Math.round(offsetTarget + THREE.MathUtils.clamp(g.v * 260, -3, 3))
    } else if (focused === null) {
      const j = pick(e.clientX, e.clientY)
      if (j !== null) focus(j)
    }
    schedule()
  }
  const onLeave = () => setHover(null)
  const onWheel = (e: WheelEvent) => {
    // Horizontal trackpad swipes browse; vertical wheel keeps scrolling the page.
    if (focused !== null || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return
    e.preventDefault()
    offsetTarget += e.deltaX / stride()
    schedule()
  }
  canvas.addEventListener("pointerdown", onDown)
  canvas.addEventListener("pointermove", onMove)
  canvas.addEventListener("pointerup", onUp)
  canvas.addEventListener("pointercancel", onUp)
  canvas.addEventListener("pointerleave", onLeave)
  canvas.addEventListener("wheel", onWheel, { passive: false })

  // ---------- Commands ------------------------------------------------------------------

  function centerIndex() {
    // The case sitting at slot 0, i.e. nearest the offset.
    return slotIndex(offsetTarget)
  }
  function focus(j: number) {
    if (focused !== null) return
    focused = j
    focusAt = clock
    setHover(null)
    orbit.yaw = 0.32
    orbit.pitch = -0.08
    orbit.vy = orbit.vp = 0
    cases.forEach((c, i) => {
      if (i === j) launch(c, "focus", 0)
      else launch(c, "away", Math.min(0.3, Math.abs(wrap(i - offset, COUNT)) * 0.03))
    })
    events.onFocus(cases[j].project)
    schedule()
  }
  function unfocus() {
    if (focused === null) return
    const j = focused
    focused = null
    cases.forEach((c, i) => {
      if (i === j) launch(c, "unfocus", 0)
      else {
        launch(c, "return", 0.45 + Math.min(0.4, Math.abs(wrap(i - offset, COUNT)) * 0.035))
        c.out.multiplyScalar(1)
      }
    })
    events.onFocus(null)
    schedule()
  }
  function setLayout(next: Layout) {
    if (next === layout || focused !== null) return
    layout = next
    offsetTarget = Math.round(offsetTarget)
    cases.forEach((c, i) => launch(c, "swap", Math.min(0.45, Math.abs(wrap(i - offset, COUNT)) * 0.045)))
    schedule()
  }

  // ---------- Loop ----------------------------------------------------------------------

  let raf = 0,
    last = 0,
    visible = true,
    disposed = false
  function frame(now: number) {
    raf = 0
    if (disposed || !visible) return
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016)
    last = now
    step(dt)
    const center = centerIndex()
    if (center !== lastCenter) {
      lastCenter = center
      events.onCenter(cases[center].project)
    }
    renderer.render(scene, camera)
    schedule()
  }
  function schedule() {
    if (!raf && !disposed && visible) raf = requestAnimationFrame(frame)
  }
  function resize() {
    const w = Math.max(1, canvas.clientWidth),
      h = Math.max(1, canvas.clientHeight)
    aspect = w / h
    renderer.setSize(w, h, false)
    camera.aspect = aspect
    camera.updateProjectionMatrix()
    schedule()
  }
  resize()

  return {
    resize,
    setLayout,
    focus(project: number) {
      if (!Number.isInteger(project) || project < 0 || project >= releases.length) return
      offsetTarget = offset + wrap(project - offset, releases.length)
      focus(slotIndex(offsetTarget))
    },
    focusCenter() {
      focus(centerIndex())
    },
    unfocus,
    next() {
      offsetTarget = Math.round(offsetTarget) + 1
      schedule()
    },
    previous() {
      offsetTarget = Math.round(offsetTarget) - 1
      schedule()
    },
    setVisible(v: boolean) {
      visible = v
      if (v) {
        last = 0
        schedule()
      }
    },
    dispose() {
      disposed = true
      cancelAnimationFrame(raf)
      canvas.removeEventListener("pointerdown", onDown)
      canvas.removeEventListener("pointermove", onMove)
      canvas.removeEventListener("pointerup", onUp)
      canvas.removeEventListener("pointercancel", onUp)
      canvas.removeEventListener("pointerleave", onLeave)
      canvas.removeEventListener("wheel", onWheel)
      ;[trayGeo, lidGeo, railV, railH, discGeo, hubGeo, stripGeo, edgeGeo, hitGeo].forEach((g) => g.dispose())
      ;[trayMat, lidMat, railMat, hubMat, discEdgeMat, hitMat, underMat].forEach((m) => m.dispose())
      art.forEach((a) => {
        a.labelTex.dispose()
        a.spineTex.dispose()
        a.label.dispose()
        a.spine.dispose()
      })
      cases.forEach((c) => (c.cover?.material as THREE.Material | undefined)?.dispose())
      underTex.dispose()
      envMap.dispose()
      pmrem.dispose()
      renderer.dispose()
    },
  }
}
export type DiscScene = NonNullable<ReturnType<typeof createDiscScene>>
