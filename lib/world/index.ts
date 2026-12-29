import * as THREE from "three"
import { glide } from "../glide"
import { heading } from "../moves"
import { announce, opening } from "../opening"
import { projectBySlug, projects } from "../projects"
import { journey } from "../content"
import { HOME, NIGHT, page as plain, rooms, straps, type Room } from "../rooms"
import { CRAMPED, PORTRAIT } from "../screen"
import { getStage, setStage, subscribe, type Stage } from "../stage"
import { getTheme, showWith, tint, type Theme } from "../theme"
import { tools } from "../tools"
import { OFFICE, places, visit, visited } from "../places"
import { Collection, sameMode, type Mode } from "./collection"
import { Edge, Ground, Shadows, type Flood } from "./ground"
import { DISTANCE, TALL, View } from "./kit"
import { Letters } from "./letters"
import { light, lightUp } from "./light"
import { clamp, damp, dwell, easeInOut, shorter, smooth } from "./math"
import { gapUnder, Nameplate } from "./nameplate"
import { perform } from "./opening"
import { Pace } from "./pace"
import { Page, startScore, type Score } from "./page"
import { URGENT } from "./press"
import { Prints } from "./prints"
import { SkillDisc } from "./record"
import { Spectrum } from "./spectrum"
import { reachedAt, Sweep } from "./sweep"
import type { City } from "./city/city"
import type { Grip, Lanyard } from "./lanyard/lanyard"
import { pausing } from "./lanyard/plan"
import { Teller } from "./tales/teller"
import { Words } from "./words"

/*
 * The room behind the page. One renderer for the whole visit: it is told which page is open and
 * reads the scroll position; everything else (what flies where, in what light) happens here.
 */

export type World = { route(path: string): void; dispose(): void }
type Go = (href: string, patch?: Partial<Stage>) => void

const placeOf = (path: string): Mode => {
  const slug = path.match(/^\/work\/([^/]+)/)?.[1]
  const index = slug ? projectBySlug(slug) : -1
  return path === "/" ? { kind: "home" } : index >= 0 ? { kind: "project", index } : { kind: "missing" }
}

/** The parts of the page that take the colours of the room they are in. */
const HEADER = ":is(.site-header, .stops)"

/** Give the browser a chance to paint and respond between pieces of heavy work. */
const breathe = () => new Promise<void>((next) => setTimeout(next))

export async function createWorld(canvas: HTMLCanvasElement, go: Go, gone: () => boolean): Promise<World> {
  const root = document.documentElement
  const touch = matchMedia("(pointer: coarse)").matches
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
    failIfMajorPerformanceCaveat: true,
  })
  // Every material here encodes its own colour.
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace

  let started = false
  let raf = 0
  let last = 0
  let quiet = 0

  // ---------- Build the room -------------------------------------------------------------

  const start = placeOf(location.pathname)
  const prints = new Prints(renderer)
  prints.start({ small: touch, first: start.kind === "project" ? start.index : null, opening }, () => wake())
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera((2 * Math.atan(TALL / 2 / DISTANCE) * 180) / Math.PI, 1, 0.1, 90)
  const view = new View()
  announce()
  const page = new Page()
  lightUp()
  const ground = new Ground()
  const shadows = new Shadows()
  const edge = new Edge()
  const collection = new Collection(prints)
  await breathe()
  const letters = new Letters()
  await breathe()
  const name = new Nameplate()
  await breathe()
  const skill = new SkillDisc(prints)
  const spectrum = new Spectrum()
  await breathe()
  const act = perform(opening, prints)
  scene.add(act.group, ground.mesh, shadows.mesh, letters.group, name.group, collection.group, skill.mesh, spectrum.group, edge.mesh)
  const scenes = act.inside ? [scene, act.inside] : [scene]

  const teller = new Teller(renderer, () => wake())
  /** The ribbons and their ID cards, once they have been sent for and made. */
  let lanyard: Lanyard | null = null
  let sent = false
  async function weave() {
    if (sent) return
    sent = true
    try {
      const { Lanyard } = await import("./lanyard/lanyard")
      const made = await Lanyard.make(prints, breathe)
      await made.prepare(renderer, camera, scene)
      if (gone()) return made.dispose()
      lanyard = made
      scene.add(made.group)
      remeasure()
    } catch (error) {
      // There are still the words.
      console.warn("The lanyard could not be made.", error)
    }
  }

  /** The night city at the end of the page, in the same way. */
  let city: City | null = null
  let founded = false
  async function settle() {
    if (founded) return
    founded = true
    try {
      const { City } = await import("./city/city")
      const made = new City()
      await breathe()
      await made.prepare(renderer, camera, scene)
      if (gone()) return made.dispose()
      city = made
      scene.add(made.group)
      remeasure()
    } catch (error) {
      // There are still the stars.
      console.warn("The city could not be built.", error)
    }
  }

  const pace = new Pace()
  /** Pixels the screen has for each of the page's. It changes with zoom, and from screen to screen. */
  let ratio = devicePixelRatio
  const portrait = matchMedia(PORTRAIT)
  const cramped = matchMedia(CRAMPED)
  /** The window is tall enough for held screens. Otherwise the plain page shows and the room waits. */
  let fits = true
  function resize() {
    const fit = !cramped.matches
    if (fit !== fits) {
      fits = fit
      root.classList.toggle("fx", fit)
      if (fit) page.collect()
      else undress()
      if (started) {
        setStage({ live: fit })
        if (fit) glide.start()
        else glide.stop()
      }
    }
    if (!fit) return root.classList.remove("flow")
    settleAbout()
    const w = Math.max(1, canvas.clientWidth)
    const h = Math.max(1, canvas.clientHeight)
    const probe = document.querySelector<HTMLElement>(".pin, .missing")
    view.resize(w, h, Math.min(h, probe?.offsetHeight && probe.classList.contains("pin") ? probe.offsetHeight : innerHeight), portrait.matches)
    ratio = devicePixelRatio
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    sharpen()
    remeasure()
  }
  const drawn = new THREE.Vector2()
  /** Draw as sharply as the screen can show and this computer can keep up with. */
  function sharpen() {
    const density = pace.density(ratio)
    light.uScreen.value.set(view.w, view.h, density)
    // Setting the size empties the picture and makes a new one, so only when it has changed.
    renderer.getSize(drawn)
    if (drawn.x === view.w && drawn.y === view.h && renderer.getPixelRatio() === density) return
    renderer.setDrawingBufferSize(view.w, view.h, density)
  }
  /** About holds still while all of its words fit on one screen, and scrolls normally otherwise. */
  function settleAbout() {
    const y = scrollY
    const link = location.hash ? document.getElementById(location.hash.slice(1)) : null
    const arrived = link && Math.abs(link.getBoundingClientRect().top - parseFloat(getComputedStyle(root).scrollPaddingTop)) < 4
    const was = root.classList.contains("flow")
    root.classList.remove("flow")
    root.classList.toggle("flow", portrait.matches || (page.overflows() ?? was))
    // Everything after About has moved. Stay where the link led, or where the reader was.
    if (arrived) link.scrollIntoView()
    else if (scrollY !== y) scrollTo(0, y)
  }
  function remeasure() {
    page.measure(view)
    glide.measure()
    const [top, bottom] = [view.y(page.gap.top), view.y(page.gap.bottom)]
    collection.fit(view, view.tall ? top : gapUnder(top, bottom), bottom, view.y(page.tour.top), view.y(page.tour.bottom))
    lanyard?.fit(view, page.tour.top, page.floor)
    city?.fit(view)
    name.fit(view, page.name, page.titled)
    wake()
  }

  // ---------- State ----------------------------------------------------------------------

  let mode: Mode = { kind: "home" }
  /** The page that is open. The room can be ahead of it, on its way to the next. */
  let place: Mode = mode
  let score: Score = startScore()
  let time = 0
  /** Where the reader was on the home page, if they have been there. */
  let homeScroll: number | null = null
  const shelfAt = () => (document.getElementById("work")?.getBoundingClientRect().top ?? 0) + scrollY
  let sway = 0
  /** The tool whose ray is singled out, or the last one that was, and how far. */
  let pick: number | null = null
  let picked = 0
  /** Seconds the reader has spent with the roles, until the office counts as visited. */
  let read = 0
  let lastY = scrollY
  let pulses = getStage().pulse
  let night = 0
  /** How far a project's colour covers the home page's, and where it spreads from. */
  const wipe = { x: 0, y: 0, v: 0, to: 0 }
  const sweep = new Sweep(HOME)
  /** The lights, and where a change of them spreads from: the switch. */
  const lights = new Sweep<Theme>(getTheme(), 0)
  const lit = { x: 0, y: 0 }
  const words = new Words()
  const lamp = new THREE.Vector2(-0.35, 0.35)
  const beam = new THREE.Vector3()
  const aim = new THREE.Vector2(-0.35, 0.35)
  let steered = -10
  /** How far the reader's own viewpoint follows the pointer: not at all when it has been left alone. */
  let sideways = 0
  /** The name was lit when the reader turned back into the opening, so it is not put out in front of them. */
  let kept = false
  /** The room the header has been dressed for, or null when it has to be done again. */
  let worn: Room | null = null

  const reach = (f: { x: number; y: number }) =>
    Math.hypot(Math.max(f.x, view.w - f.x), Math.max(f.y, view.h - f.y)) + 30

  const destination = () => heading(place, page.knows(view))

  function enter(next: Mode, picked?: number) {
    const was = mode
    if (sameMode(was, next)) return
    mode = next
    collection.go(next, score, picked)
    if (next.kind === "home") {
      // The colour closes in on the case. If it was still spreading, it goes back where it came from.
      if (wipe.v >= 1) {
        const at = collection.subject.move.pose.p
        Object.assign(wipe, { x: view.px(at.x, at.z), y: view.py(at.y, at.z) })
      }
      wipe.to = 0
    } else {
      const room = next.kind === "project" ? rooms[next.index] : HOME
      if (wipe.v <= 0) {
        const c = collection.subject
        const from = score.unbox >= 0.95 ? c.disc.position : c.move.pose.p
        Object.assign(wipe, { x: clamp(view.px(from.x, from.z), 0, view.w), y: clamp(view.py(from.y, from.z), 0, view.h) })
        sweep.set(room)
      } else sweep.to(room, was.kind === "project" && next.kind === "project" ? shorter(was.index, next.index, projects.length) : 1)
      wipe.to = 1
    }
    wake()
  }

  const mixed = { light: new THREE.Color(), dark: new THREE.Color() }
  const second = new THREE.Color()
  const third = new THREE.Color()
  /** A room between two others, each colour part of the way. Kept for as long as the reader stands still. */
  const between = { a: HOME, b: HOME, t: 0, room: HOME }
  function halfway(a: Room, b: Room, t: number) {
    if (t <= 0 || a === b) return a
    if (t >= 1) return b
    if (between.a === a && between.b === b && between.t === t) return between.room
    const paint = (k: Theme) => ({ wall: `#${second.set(a[k].wall).lerp(third.set(b[k].wall), t).getHexString()}`, ink: a[k].ink })
    return Object.assign(between, { a, b, t, room: { name: a.name, light: paint("light"), dark: paint("dark") } }).room
  }
  /** Colour of the home page's room for the current scroll position. */
  function homeRoom(s: Score) {
    const n = projects.length
    let a = HOME
    let b = HOME
    let t = 0
    const f: Flood = { x: view.w * 0.66, y: view.h * 0.5, r: 0 }
    const follow = (i: number) => {
      const p = collection.discOf(i).position
      f.x = view.px(p.x, p.z)
      f.y = view.py(p.y, p.z)
    }
    const { dim } = s.light
    if (dim >= 1) a = b = NIGHT
    else if (dim > 0) {
      // The light draws in around the disc and goes out.
      a = NIGHT
      t = 1 - dim
      f.x = view.px(skill.mesh.position.x)
      f.y = view.py(skill.mesh.position.y)
    } else if (s.exit >= 1) {
      // Along the lanyard, from the colour of one strap to the next, and out of the last with the disc.
      const last = journey.length - 1
      const at = clamp(pausing(s.along), 0, last)
      const i = Math.min(last - 1, Math.floor(at))
      const [from, to, share] = s.hand > 0 ? [straps[last], HOME, smooth(0.15, 0.75, s.hand)] : [straps[i], straps[i + 1], smooth(0, 1, at - i)]
      const room = halfway(from, to, share)
      ground.home(room, room, f)
      for (const k of ["light", "dark"] as const) mixed[k].set(room[k].wall)
      return { room: share > 0.5 ? to : from, night: false }
    } else if (s.exit > 0) {
      a = rooms[n - 1]
      b = straps[0]
      t = smooth(0.12, 0.9, s.exit)
      f.x = view.w * 1.15
      f.y = view.h * 0.55
    } else if (s.unbox < 1) {
      b = rooms[0]
      t = smooth(0.62, 1, s.unbox)
      follow(0)
    } else {
      const i = Math.min(n - 2, Math.floor(s.station))
      a = rooms[i]
      b = rooms[i + 1]
      t = smooth(0.3, 0.84, s.station - i)
      follow(i + 1)
    }
    f.r = t <= 0 ? 0 : t >= 1 ? reach(f) * 1.2 : t ** 1.5 * reach(f)
    ground.home(a, b, f)
    for (const k of ["light", "dark"] as const) mixed[k].set(a[k].wall).lerp(second.set(b[k].wall), t)
    // As the lights go down, the header is in the dark once the last of them no longer reaches it.
    const there = dim > 0 ? Math.hypot(f.x - view.w / 2, f.y - 38) < f.r : t > 0.5
    return { room: there ? b : a, night: dim > 0.6 }
  }

  /** The header, and the browser's own bars, take the colour of the room they are in. */
  function dress(room: Room) {
    if (room === worn) return
    worn = room
    const paint = (theme: Theme) => {
      for (const el of document.querySelectorAll<HTMLElement>(HEADER)) {
        el.style.setProperty("--fg", room[theme].ink)
        el.style.setProperty("--bg", room[theme].wall)
      }
    }
    // In the middle of a change of lights, its words still have to turn, but between this room's colours.
    const { under, over, spread } = lights
    if (spread < 1) words.turn(`${HEADER}, ${HEADER} *`, () => paint(under), () => paint(over))
    paint(getTheme())
    const { wall, ink } = room[getTheme()]
    tint(wall)
    root.style.backgroundColor = wall
    root.style.scrollbarColor = `color-mix(in srgb, ${ink} 45%, ${wall}) ${wall}`
  }
  /** Give the page back as it was, readable without the room. */
  function undress() {
    page.release()
    words.done()
    lights.set(getTheme())
    worn = null
    for (const el of document.querySelectorAll<HTMLElement>(HEADER)) {
      el.style.removeProperty("--fg")
      el.style.removeProperty("--bg")
    }
    tint(plain[getTheme()].ground)
    root.style.backgroundColor = root.style.scrollbarColor = ""
    delete root.dataset.scene
  }
  /** Someone has flipped the switch: the change spreads from there, over the room and the page together. */
  function relight(change: () => void) {
    if (!started || !fits) {
      lights.set(getTheme())
      return change()
    }
    const turn = () => {
      const room = worn
      worn = null
      change()
      if (room) dress(room)
    }
    // Flipped back already: what is on its way returns, and takes the words along.
    if (lights.spread < 1) turn()
    else {
      const { left, top, width, height } = document.querySelector(".lights")!.getBoundingClientRect()
      Object.assign(lit, { x: left + width / 2, y: top + height / 2 })
      words.begin(lit, reach(lit))
      words.turn("body *", () => {}, turn)
    }
    lights.to(getTheme(), 1)
    // Contact looks the same in either light, so its rings answer instead.
    if (worn === NIGHT) city?.pulse()
    wake()
  }

  // ---------- Loop -----------------------------------------------------------------------

  function frame(now: number) {
    // Some frames are drawn directly, while another may already be queued: never run two loops.
    cancelAnimationFrame(raf)
    raf = 0
    if (devicePixelRatio !== ratio) resize()
    // The plain page took over after this frame was asked for. Leave it alone.
    if (!fits) return
    const ms = last ? now - last : 16.7
    last = now
    const dt = clamp(ms / 1000, 0, 0.05)
    time += dt
    if (time > 4 && pace.frame(ms, ratio)) sharpen()
    glide.tick(dt)
    if (prints.upload()) quiet = 0

    const stage = getStage()
    const y = scrollY
    const speed = (y - lastY) / view.h / Math.max(dt, 0.004)
    lastY = y
    sway = damp(sway, clamp(speed, -6, 6), 10, dt)

    enter(destination())
    const home = mode.kind === "home"
    const here = home && document.querySelector(".home") !== null
    if (here) {
      score = page.read(y, view)
      if (stage.wanted) {
        const { kind, index } = stage.wanted
        glide.to(kind === "station" ? page.stationTop(index) : kind === "group" ? page.groupTop(index) : page.roleTop(index))
        setStage({ wanted: null })
      }
      const station = score.unbox < 0.9 || score.exit > 0.3 ? null : Math.round(dwell(score.station))
      const group = score.light.near > 0.5 && score.light.join < 0.5 ? Math.round(score.light.focus) : null
      setStage({ scene: score.scene, station, role: score.role, group })
      // Only one that is open can be singled out.
      const tool = stage.tool !== null && page.fan.open[tools[stage.tool].group] > 0.6 ? stage.tool : null
      if (tool !== null) pick = tool
      picked = damp(picked, tool === null ? 0 : 1, 9, dt)
      if (Math.abs(picked - (tool === null ? 0 : 1)) > 0.004) wake()
      page.fan.update(score.light, pick, picked)
      if (root.dataset.scene !== score.scene) root.dataset.scene = score.scene
      page.paint(score)
    } else if (!home && stage.scene) {
      setStage({ scene: null, station: null })
      delete root.dataset.scene
    }
    const story = page.tell(y)
    if (story && stage.wanted?.kind === "part") {
      glide.to(page.partTop(stage.wanted.index))
      setStage({ wanted: null })
    }

    // The lamp follows the pointer, or wanders by itself where there is none.
    const led = !touch && time - steered <= 6
    if (!led) aim.set(Math.sin(time * 0.43) * 0.75, Math.sin(time * 0.61 + 1) * 0.5 + 0.2)
    lamp.x = damp(lamp.x, aim.x, 5, dt)
    lamp.y = damp(lamp.y, aim.y, 5, dt)
    light.uLamp.value.set(lamp.x * view.half * 0.95, lamp.y * 2.7 + 0.5, 4.4)
    sideways = damp(sideways, led ? 1 : 0, 3, dt)
    camera.position.set(lamp.x * 0.24 * sideways, lamp.y * 0.13 * sideways, DISTANCE)
    camera.lookAt(0, 0, 0)
    if (home && score.light.beam > 0) {
      // The beam is the only lamp there is now.
      const { x, y } = page.fan.lamp
      light.uLamp.value.lerp(beam.set(view.x(x), view.y(y), 1.6), score.light.beam * (1 - score.light.join))
    }

    // The shelf waits for the opening to end, and leaves again if the reader goes back into it.
    const playing = home && score.opening < 1
    if (home && playing !== collection.waiting) {
      if (playing) collection.depart()
      else if (score.unbox < 0.4) collection.arrive()
      else collection.settle()
    }
    if (!playing) kept = true
    else if (score.opening < 0.88) kept = false

    // Whatever is pointed at or on show may well be opened next.
    if (home) teller.fetch(stage.hover ?? stage.station)

    // The case is only a door: once it is open, the project's own world comes out of it.
    const index = mode.kind === "project" ? mode.index : null
    const telling = teller.update(dt, index, collection.opened, sameMode(place, mode) ? story : null, { view, frame: page.frame, lamp, time, hand: led })
    collection.sunk = teller.index === index ? teller.shown : 0
    if (stage.layout !== collection.layout) collection.arrange(stage.layout)
    if (home && collection.mode.kind === "home" && !pointed) {
      collection.hover = stage.hover === null ? null : hovered !== null && collection.cases[hovered].project === stage.hover ? hovered : (hovered = collection.nearest(stage.hover))
      if (stage.hover === null) hovered = null
    }

    const past = home && score.exit >= 1
    let busy = collection.update(dt, view, score, lamp, past)
    if (telling) busy = true
    if (lights.update(dt)) busy = true
    letters.update(view, score, collection.stage, home && !past, dt)
    act.group.visible = playing
    if (playing) {
      act.update({ dt, time, p: score.opening, view, camera, lamp, hand: led, title: name.title, hole: name.hole })
      act.part.dark = score.opening >= 0.5 && !kept
      if (here) page.label(act.labels)
      busy = true
    }
    if (name.update(dt, view, { unbox: score.unbox, home, pointer: led ? aim : null, cases: collection.cases, lights, part: playing ? act.part : undefined })) busy = true
    const s = home ? score : null
    if (home && (score.station > 1.5 || score.exit > 0)) weave()
    const hanging = lanyard?.update(dt, { enter: s?.enter ?? 0, along: score.along, hand: score.hand }, lamp, sway) ?? false
    if (hanging) busy = true
    if (stage.pulse !== pulses) {
      pulses = stage.pulse
      skill.pulse()
      city?.pulse()
    }
    if (skill.update(dt, view, { enter: s?.about.enter ?? 0, hand: score.hand, seal: hanging ? lanyard!.seal : null, light: score.light, spot: score.about.spot }, page.fan, lamp, sway)) {
      busy = true
      camera.updateMatrixWorld()
      skill.landing(camera, view, spectrum.at)
      spectrum.update(score.light, page.fan)
    } else spectrum.group.visible = false
    if (here && score.enter >= 1 && score.hand === 0 && read < 1.5 && (read += dt) >= 1.5) setStage({ lit: visit(OFFICE) })
    if (here && score.enter > 0.5) settle()
    if (city) {
      if (stage.place === null) city.face(null)
      if (city.update(dt, view, camera, { on: here, through: score.light.through, hole: skill.hole, tip: score.tip, lit: stage.lit, place: stage.place })) {
        busy = true
        if (here) page.mark(city.marks, city.sign, stage.place, view.tall, dt, view.w)
      }
    }

    shadows.begin()
    collection.shadows(shadows, score, view)
    if (home && !past) letters.shadows(shadows, view, score)
    name.shadows(shadows, view)
    if (playing) act.shadows?.(shadows)
    shadows.end()

    // Colour.
    const at = homeRoom(score)
    if (wipe.v !== wipe.to) {
      wipe.v = clamp(wipe.v + (Math.sign(wipe.to - wipe.v) * dt) / 0.95)
      busy = true
    }
    if (sweep.update(dt)) busy = true
    const { under, over, side, spread } = sweep
    const e = easeInOut(wipe.v)
    ground.wipe({ x: wipe.x, y: wipe.y, r: wipe.v <= 0 ? 0 : wipe.v >= 1 ? 1e5 : e * reach(wipe) })
    const swap = { x: side > 0 ? view.w * 1.1 : -view.w * 0.1, y: view.h * 0.5, r: 0 }
    swap.r = spread >= 1 ? 1e5 : spread * reach(swap)
    ground.page(under, over, swap)
    ;(["light", "dark"] as const).forEach((k, i) => {
      second.set(under[k].wall).lerp(third.set(over[k].wall), spread)
      light.uRooms.value[i].copy(mixed[k]).lerp(second, e)
    })
    const outside = at.night && wipe.v < 0.5
    night = damp(night, outside ? 1 : 0, outside ? 7 : 9, dt)
    light.uNight.value = night
    dress(wipe.v > 0.5 ? (spread > 0.5 ? over : under) : playing && act.night ? NIGHT : at.room)
    ground.spot((lamp.x * 0.5 + 0.5) * view.w, (0.5 - lamp.y * 0.5) * view.h, view.h * 0.62, smooth(0.6, 1, night) * smooth(0, 0.5, score.tip))

    // Light.
    const turned = lights.spread
    light.uDusk.value = (turned < 1 ? lights.under : lights.over) === "dark" ? 1 : 0
    light.uChange.value.set(lit.x, lit.y, turned < 1 ? turned * reach(lit) : 0)
    light.uTime.value = time
    edge.update()
    if (turned < 1) words.at(reachedAt(turned))
    else words.done()

    if (Math.abs(aim.x - lamp.x) + Math.abs(aim.y - lamp.y) > 0.004 || Math.abs(sway) > 0.01 || Math.abs(night - (outside ? 1 : 0)) > 0.004) busy = true
    if (playing && act.render) act.render(renderer, scene, camera)
    else renderer.render(scene, camera)
    teller.render()

    // A still room needs no more frames until something happens.
    quiet = busy ? 0 : quiet + 1
    if (quiet < 20) schedule()
    else last = 0
  }
  function schedule() {
    if (!raf && started && fits) raf = requestAnimationFrame(frame)
  }
  function wake() {
    quiet = 0
    schedule()
  }

  // ---------- Pointer --------------------------------------------------------------------

  const caster = new THREE.Raycaster()
  const ndc = new THREE.Vector2()
  const rayAt = (e: { clientX: number; clientY: number }) => {
    ndc.set((e.clientX / view.w) * 2 - 1, 1 - (e.clientY / view.h) * 2)
    caster.setFromCamera(ndc, camera)
    return caster.ray
  }
  let hovered: number | null = null
  /** The pointer itself, rather than a link, is choosing the lifted case. */
  let pointed = false
  type Hold = {
    id: number
    kind: string
    x: number
    y: number
    lx: number
    ly: number
    t: number
    moved: boolean
    /** The shelf was spinning, and this press was only to stop it. */
    caught: boolean
    speed: number
    el: HTMLElement
    card?: Grip
  }
  let hold: Hold | null = null
  const surfaceOf = (e: Event) => (e.target instanceof Element ? e.target.closest<HTMLElement>("[data-surface]") : null)

  /** What the pointer would act on, for the cursor and for clicks. */
  function under(kind: string, e: PointerEvent) {
    const ray = rayAt(e)
    if (kind === "work") {
      if (score.opening < 1) return { type: "opening" as const }
      if (score.unbox < 0.03) return { type: "case" as const, j: collection.pick(ray) }
      if (score.unbox >= 1 && score.exit === 0) {
        const i = Math.round(score.station)
        if (collection.hits(collection.discOf(i), ray)) return { type: "tour" as const, i }
      }
    }
    if (kind === "lanyard") return { type: "card" as const, hit: score.hand > 0 ? null : (lanyard?.pick(ray) ?? null) }
    if (kind === "case" && mode.kind === "project" && teller.shown < 0.5) return { type: "shown" as const, on: collection.pick(ray) !== null || collection.hits(collection.subject.disc, ray) }
    return null
  }
  /** The place in the city under the pointer. */
  const placeAt = (kind: string, e: PointerEvent) => (kind === "city" && city && score.contact > 0.5 ? city.pick(e.clientX, e.clientY, view, camera) : null)
  function point(j: number | null) {
    pointed = j !== null
    if (hovered === j) return
    hovered = j
    collection.hover = j
    setStage({ hover: j === null ? null : collection.cases[j].project })
  }

  /** The place in the city that the pointer itself is over, rather than its name. */
  let over: number | null = null
  function visiting(i: number | null) {
    if (over === i) return
    over = i
    setStage({ place: i })
  }

  const onDown = (e: PointerEvent) => {
    if (!e.isPrimary || e.button !== 0) return
    const el = surfaceOf(e)
    if (!el) return
    const kind = el.dataset.surface!
    el.setPointerCapture(e.pointerId)
    const caught = collection.stop()
    hold = { id: e.pointerId, kind, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: e.timeStamp, moved: false, caught, speed: 0, el }
    const hit = under(kind, e)
    if (hit?.type === "card" && hit.hit) hold.card = hit.hit
    wake()
  }
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== "touch" || hold) {
      aim.set((e.clientX / view.w) * 2 - 1, 1 - (e.clientY / view.h) * 2)
      steered = time
      wake()
    }
    if (hold && hold.id === e.pointerId) {
      const h = hold
      const dx = e.clientX - h.lx
      const dy = e.clientY - h.ly
      const seconds = Math.max(4, e.timeStamp - h.t) / 1000
      if (!h.moved && Math.hypot(e.clientX - h.x, e.clientY - h.y) > 6) {
        h.moved = true
        if (h.kind === "work" || h.kind === "case") collection.dragging = true
        if (h.kind === "case" && teller.shown > 0.5) teller.held = true
        if (h.kind === "city" && city) city.held = true
        point(null)
        visiting(null)
        h.el.style.cursor = "grabbing"
      }
      if (h.moved) {
        if (h.kind === "work" && score.opening < 1) act.drag?.(dx, seconds)
        else if (h.kind === "work" && score.unbox < 0.03) {
          const slots = collection.drag(dx, view)
          h.speed = damp(h.speed, slots / seconds, 18, seconds)
        } else if (h.kind === "city") city?.drag(dx, seconds)
        else if (teller.held) teller.drag(dx, seconds)
        else if (h.kind === "case") {
          const o = collection.orbit
          o.yaw += dx * 0.0085
          o.pitch = clamp(o.pitch + dy * 0.0065, -0.9, 0.9)
          o.vy = clamp((dx * 0.0085) / seconds, -7, 7)
          o.vp = clamp((dy * 0.0065) / seconds, -4, 4)
        } else if (h.card) lanyard?.drag(h.card, rayAt(e))
      }
      h.lx = e.clientX
      h.ly = e.clientY
      h.t = e.timeStamp
      return
    }
    if (e.pointerType === "touch") return
    const el = surfaceOf(e)
    if (!el) {
      if (pointed) point(null)
      if (e.target instanceof Element && e.target.closest(".place")) over = null
      else visiting(null)
      return
    }
    const hit = under(el.dataset.surface!, e)
    if (hit?.type === "case") point(hit.j)
    else if (pointed) point(null)
    const found = placeAt(el.dataset.surface!, e)
    visiting(found)
    const hot =
      (hit?.type === "case" && hit.j !== null) || hit?.type === "tour" || (hit?.type === "card" && hit.hit) || (hit?.type === "shown" && hit.on) || found !== null
    el.style.cursor = hot ? "pointer" : el.dataset.surface === "work" && score.unbox < 0.03 && (score.opening === 1 || act.drag) ? "grab" : (el.dataset.surface === "case" && teller.shown > 0.5) || (el.dataset.surface === "city" && score.contact > 0.5) ? "grab" : ""
  }
  const onUp = (e: PointerEvent) => {
    if (!hold || hold.id !== e.pointerId) return
    const h = hold
    hold = null
    collection.dragging = teller.held = false
    if (city) city.held = false
    h.el.style.cursor = ""
    const stale = e.timeStamp - h.t > 80
    if (h.card) lanyard?.drop(h.card)
    if (stale) collection.stop()
    if (e.type === "pointerup" && !h.moved && !h.caught) click(h, e)
    else if (h.kind === "work" && h.moved && !stale) collection.fling(h.speed)
    wake()
  }
  function click(h: Hold, e: PointerEvent) {
    const hit = under(h.kind, e)
    const found = placeAt(h.kind, e)
    if (hit?.type === "case" && hit.j !== null) {
      const index = collection.cases[hit.j].project
      point(null)
      enter({ kind: "project", index }, hit.j)
      go(`/work/${projects[index].slug}`, { opening: index, hover: null })
    } else if (hit?.type === "case" || hit?.type === "opening") name.tap(rayAt(e))
    else if (hit?.type === "tour") go(`/work/${projects[hit.i].slug}`, { opening: hit.i })
    else if (hit?.type === "card" && hit.hit) {
      const { i } = hit.hit
      if (journey[i] === score.role) lanyard?.flip(i)
      else glide.to(page.roleTop(journey[i]))
    } else if (hit?.type === "shown" && hit.on) collection.takeOut()
    else if (found !== null) {
      // MCX, in the middle, is the first of the roles.
      const project = places[found]?.project
      if (found === places.length) glide.to(page.roleTop(0))
      else if (project === null) glide.toAnchor("experience")
      else go(`/work/${projects[project].slug}`, { opening: project })
    }
  }

  const onKey = (e: KeyboardEvent) => {
    wake()
    if (mode.kind !== "project" || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
    const n = projects.length
    const to = e.key === "ArrowRight" ? (mode.index + 1) % n : e.key === "ArrowLeft" ? (mode.index + n - 1) % n : null
    if (to !== null) go(`/work/${projects[to].slug}`, { opening: to })
    else if (e.key === "Escape") go("/", { returning: true })
  }
  /** Tabbing to something that is off stage scrolls it on. */
  const onFocus = (e: FocusEvent) => {
    const el = e.target
    if (mode.kind === "missing" || !(el instanceof Element) || !el.matches(":focus-visible")) return
    const name = el.closest(".places li")
    if (name) city?.face([...name.parentElement!.children].indexOf(name))
    requestAnimationFrame(() => {
      const top = page.revealing(el, mode.kind === "home" ? page.read(scrollY, view) : score, scrollY)
      if (top !== null) glide.to(top)
    })
  }
  const onScroll = () => {
    if (place.kind === "home" && destination().kind === "home") homeScroll = scrollY
    wake()
  }
  const onLost = (e: Event) => {
    e.preventDefault()
    api.dispose()
    root.classList.remove("fx", "flow")
  }

  // ---------- Life -----------------------------------------------------------------------

  const listeners = new AbortController()
  const { signal } = listeners
  let current = ""
  const api: World = {
    route(path) {
      if (signal.aborted || path === current) return
      current = path
      place = placeOf(path)
      page.collect()
      setStage({ hover: null, place: null, tool: null, lit: place.kind === "project" ? visit(place.index) : visited() })
      hovered = over = null
      pointed = false
      // Someone who came straight to a project goes back to the shelf, not to what comes before it.
      if (place.kind === "home" && getStage().returning) scrollTo(0, homeScroll ?? shelfAt())
      // A link can lead right into the page, without any scrolling to remember it by.
      if (place.kind === "home" && scrollY > 0) homeScroll = scrollY
      glide.settle()
      lastY = scrollY
      resize()
      if (place.kind === "home") score = page.read(scrollY, view)
      enter(destination())
      worn = null
      wake()
    },
    dispose() {
      started = false
      cancelAnimationFrame(raf)
      listeners.abort()
      watcher.disconnect()
      unsubscribe()
      showAsBefore()
      glide.stop()
      undress()
      root.classList.remove("named")
      setStage({ live: false })
      prints.dispose()
      teller.dispose()
      for (const s of scenes)
        s.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return
          o.geometry.dispose()
          ;(o.material as THREE.Material).dispose()
        })
      light.uStudio.value?.dispose()
      light.uSpectrum.value?.dispose()
      renderer.dispose()
    },
  }

  /** Uncover the room. The name it holds takes the place of the one on the page. */
  function show() {
    canvas.style.visibility = "visible"
    root.classList.add("named")
  }

  /** Wait for the graphics card to finish what it has been given. */
  async function caughtUp() {
    const gl = renderer.getContext() as WebGL2RenderingContext
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    if (!fence) return
    gl.flush()
    for (let i = 0; i < 50; i++) {
      await new Promise((next) => setTimeout(next, 8))
      if (gl.clientWaitSync(fence, 0, 0) !== gl.TIMEOUT_EXPIRED) break
    }
    gl.deleteSync(fence)
  }

  const unsubscribe = subscribe(wake)
  const showAsBefore = showWith(relight)
  const outgrown = () => cramped.matches === fits || canvas.clientWidth !== view.w || canvas.clientHeight !== view.h
  const watcher = new ResizeObserver(() => {
    if (!outgrown()) return
    resize()
    // That emptied the picture, and the browser is about to show it.
    if (started) frame(performance.now())
  })

  api.route(location.pathname)
  // Shaders are prepared while the first pictures are being painted.
  await Promise.all([...scenes.map((s) => renderer.compileAsync(s, camera)), prints.first(start.kind === "home" ? URGENT.home : URGENT.project)])
  while (prints.upload()) await breathe()
  // Draw every object once, tiny and unseen, so nothing has to be prepared mid-animation.
  const hidden: THREE.Object3D[] = []
  renderer.setSize(8, 8, false)
  for (const s of scenes) {
    s.traverse((o) => {
      if (!o.visible) hidden.push(o)
      o.visible = true
    })
    renderer.render(s, camera)
  }
  for (const o of hidden) o.visible = false
  await caughtUp()
  if (gone()) {
    api.dispose()
    throw new Error("The page went away while the room was loading")
  }

  document.addEventListener("pointerdown", onDown, { signal })
  document.addEventListener("pointermove", onMove, { signal, passive: true })
  document.addEventListener("pointerup", onUp, { signal })
  document.addEventListener("pointercancel", onUp, { signal })
  document.addEventListener("keydown", onKey, { signal })
  document.addEventListener("focusin", onFocus, { signal })
  addEventListener("scroll", onScroll, { signal, passive: true })
  addEventListener("resize", () => outgrown() && resize(), { signal })
  document.addEventListener("visibilitychange", () => (last = 0), { signal })
  canvas.addEventListener("webglcontextlost", onLost, { signal })

  // Someone may have moved on to another page while all this was being prepared.
  api.route(location.pathname)
  wipe.v = wipe.to = mode.kind === "home" ? 0 : 1
  resize()
  watcher.observe(canvas)
  if (fits) {
    // The opening frame is drawn and waited for before anything moves, so the arrival starts smoothly.
    if (mode.kind === "home" && score.opening < 1) collection.waiting = true
    else if (mode.kind === "home" && score.unbox <= 0) collection.arrive()
    setStage({ live: true })
    frame(performance.now())
    show()
    await caughtUp()
    if (signal.aborted) return api
  }
  show()
  last = 0
  started = true
  // Turned on its side meanwhile: `resize` starts things once there is height again.
  setStage({ live: fits })
  if (fits) glide.start()
  wake()
  return api
}
