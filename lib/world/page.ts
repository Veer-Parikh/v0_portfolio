import { journey } from "../content"
import { opening } from "../opening"
import { projects } from "../projects"
import { SAID } from "./cues"
import { Fan, type LightScore, type Ray } from "./fan"
import { ABOUT, clamp, CONTACT, damp, EXPERIENCE, groupAt, LEAD, LIGHT, opened, OPENING, partAt, smooth, stopAt, STORY, telling, timeline, travel } from "./math"
import { pausing, saying, weaving } from "./lanyard/plan"
import type { View } from "./kit"
import type { Box } from "./nameplate"
import type { Label } from "./opening"
import type { Mark } from "./city/city"
import { settle, type Area, type Tag } from "./city/names"

/*
 * Reads the page's scroll position into a score the room plays from, and moves the page's own
 * text in step. Layout is measured only when it can have changed, never while scrolling.
 */

export const work = timeline(projects.length)

type Section = "work" | "experience" | "about" | "light" | "contact"
export type Scene = Exclude<Section, "light"> | "opening"
export type Score = {
  scene: Scene
  /** How far the opening has played, and then how far the page has moved while the shelf holds still. */
  opening: number
  held: number
  unbox: number
  station: number
  exit: number
  enter: number
  /** How many cards along the lanyard the reader is, and the role whose card is on show. */
  along: number
  role: number
  /** How far the little disc on the last card is on its way to its place in About. */
  hand: number
  about: { enter: number; leave: number; spot: { x: number; y: number; r: number } | null }
  light: LightScore
  /** How far the night city has come up from a map to a skyline, and the words beside it. */
  tip: number
  contact: number
}

export const startScore = (): Score => ({
  scene: "opening",
  opening: 0,
  held: 0,
  unbox: 0,
  station: 0,
  exit: 0,
  enter: 0,
  along: -1,
  role: journey[0],
  hand: 0,
  about: { enter: 0, leave: 0, spot: null },
  light: { dim: 0, aside: 0, beam: 0, split: 0, near: 0, focus: 0, join: 0, through: 0 },
  tip: 0,
  contact: 0,
})

/** Something on the page that fades and slides. Writes a style only when it changes. */
class Text {
  private o = -1
  private x = 0
  private y = NaN
  constructor(readonly el: HTMLElement) {}
  set(opacity: number, shift = 0, across = 0) {
    const o = Math.round(clamp(opacity) * 100) / 100
    const y = o === 0 ? 0 : Math.round(shift * 2) / 2
    const x = o === 0 ? 0 : Math.round(across * 2) / 2
    if (o !== this.o) {
      this.el.style.opacity = String(o)
      if (o > 0.4 !== this.o > 0.4 || this.o < 0) this.el.toggleAttribute("data-off", o <= 0.4)
      this.o = o
    }
    if (y !== this.y || x !== this.x) {
      this.el.style.transform = x || y ? `translate3d(${x}px,${y}px,0)` : ""
      this.x = x
      this.y = y
    }
  }
  clear() {
    this.el.style.opacity = this.el.style.transform = ""
    this.el.removeAttribute("data-off")
  }
}

/** The name of a tool, at the end of its ray, with the projects that use it. */
class Name {
  private at = ""
  private o = -1
  private t = -1
  private used: HTMLElement | null
  constructor(readonly el: HTMLElement) {
    this.used = el.querySelector(".used")
  }
  set({ x, y, turn, size, show, told }: Ray, largest: number) {
    const o = Math.round(show * 100) / 100
    if (o !== this.o) {
      this.el.style.opacity = String(o)
      if (o > 0.15 !== this.o > 0.15 || this.o < 0) this.el.toggleAttribute("data-off", o <= 0.15)
      this.o = o
    }
    if (o === 0) return
    const gap = largest * (0.14 + size * 0.4)
    const at = `translate(${(x + Math.cos(turn) * gap).toFixed(1)}px,${(y + Math.sin(turn) * gap - largest / 2).toFixed(1)}px) rotate(${turn.toFixed(4)}rad) scale(${size.toFixed(3)})`
    if (at !== this.at) this.el.style.transform = this.at = at
    const t = Math.round(told * 50) / 50
    if (!this.used || t === this.t) return
    this.used.style.opacity = String(t)
    if (t > 0.5 !== this.t > 0.5 || this.t < 0) this.used.toggleAttribute("data-off", t <= 0.5)
    this.t = t
  }
  clear() {
    this.el.style.opacity = this.el.style.transform = ""
    this.el.removeAttribute("data-off")
    if (!this.used) return
    this.used.style.opacity = ""
    this.used.removeAttribute("data-off")
  }
}

/** The name of a place in the night city, standing over its roof. */
class PlaceName {
  private at = ""
  private o = -1
  /** How much of it shows, as there is room for it. */
  private room = 0
  readonly tag: Tag = { x: 0, y: 0, w: 1, h: 1, front: 0 }
  constructor(readonly el: HTMLElement) {}
  measure() {
    this.tag.w = this.el.offsetWidth
    this.tag.h = this.el.offsetHeight
  }
  set(show: number, room: boolean, dt: number) {
    this.room = damp(this.room, room ? 1 : 0, 9, dt)
    const { x, y, w, h, front } = this.tag
    const o = Math.round(show * this.room * (0.8 + 0.2 * smooth(-0.6, 0.2, front)) * 50) / 50
    if (o !== this.o) {
      this.el.style.opacity = String(o)
      if (o > 0.4 !== this.o > 0.4 || this.o < 0) this.el.toggleAttribute("data-off", o <= 0.4)
      this.o = o
    }
    if (o === 0) return
    const at = `translate(${(x - w / 2).toFixed(1)}px,${(y - h).toFixed(1)}px)`
    if (at !== this.at) this.el.style.transform = this.at = at
  }
}

const ramp = (range: readonly [number, number], v: number) => clamp((v - range[0]) / (range[1] - range[0]))

export class Page {
  private header = new Text(document.querySelector<HTMLElement>(".site-header")!)
  private top: Record<Section, number> = { work: 0, experience: 0, about: 0, light: 0, contact: 0 }
  /** Where the opening begins. Work's own story starts when it is over. */
  private start = 0
  private vh = 1
  private spot = { top: 0, height: 0 }
  /** Where the About text starts and ends, for when it scrolls past the header. */
  private text = { top: 0, bottom: 0 }
  private solid = false
  private past = false
  private flow = false
  private els: {
    title: Text
    lines: Text[]
    parts: Text[]
    hero: Text
    names: Text
    captions: Text[]
    stops: Text
    experience: Text
    roles: Text[]
    woven: Text
    straps: Text
    about: Text
    rays: Name[]
    bands: Text[]
    hues: Text
    contact: Text
    footer: Text
  } | null = null
  /** The names in the city, which are only on the page while the room is running, and the words they keep clear of. */
  private names: PlaceName[] = []
  private told: Text | null = null
  private words: Area[] = []
  /** Where the light on the skill disc goes, and the name at the end of every ray. */
  readonly fan = new Fan()
  private lit = true
  /** Gap left for the shelf, in CSS pixels from the top of the screen. The name's feet, or the words under it. */
  readonly gap = { top: 0, bottom: 1 }
  /** Gap left for the tour between the header and the tallest caption. */
  readonly tour = { top: 0, bottom: 1 }
  /** Where the words of Veer's name are drawn above the shelf, and on the title. */
  name: Box[] = []
  titled: Box[] = []
  /** Size of the window all of these were measured in. */
  private seen = { w: 0, h: 0 }
  /** Top of the tallest words of a role, in CSS pixels. On phones its card hangs over them. */
  floor = 1
  /** Where the disc has arrived in About, in viewport heights from the top of Experience. */
  private landing = 1
  private project: { first: Text; parts: Text[]; end: Text; nav: Text } | null = null
  /** The part of the window that a project's world can fill, in CSS pixels. */
  readonly frame = { left: 0, top: 0, right: 1, bottom: 1 }

  /** Find this page's elements. Nothing to do anywhere but home. */
  collect() {
    const home = document.querySelector(".home")
    const tale = document.querySelector(".tale")
    this.project = tale && {
      first: new Text(tale.querySelector<HTMLElement>(".project-first")!),
      parts: [...tale.querySelectorAll<HTMLElement>(".project-parts li")].map((el) => new Text(el)),
      end: new Text(tale.querySelector<HTMLElement>(".project-end")!),
      nav: new Text(tale.querySelector<HTMLElement>(".project-nav")!),
    }
    if (!home) {
      this.els = null
      this.header.set(1)
      this.behind(false)
      return
    }
    const find = (s: string) => new Text(home.querySelector<HTMLElement>(s)!)
    const every = (s: string) => [...home.querySelectorAll<HTMLElement>(s)].map((el) => new Text(el))
    this.els = {
      title: find(".title"),
      lines: every(`[data-act="${opening}"] .line`),
      parts: every(`[data-act="${opening}"] .part`),
      hero: find(".hero"),
      names: find(".names"),
      captions: every(".tour li"),
      stops: find(".stops"),
      experience: find(".experience h2"),
      roles: every(".roles li"),
      woven: find(".woven"),
      straps: find(".straps"),
      about: find(".about-text"),
      rays: [...home.querySelectorAll<HTMLElement>(".ray")].map((el) => new Name(el)),
      bands: every(".band h3"),
      hues: find(".hues"),
      contact: find(".contact-text"),
      footer: find(".contact footer"),
    }
  }

  /** Undo everything written to the page, for when it carries on without the room. */
  release() {
    this.header.clear()
    this.header = new Text(this.header.el)
    this.behind(false)
    this.gone(false)
    if (this.project) {
      for (const t of Object.values(this.project).flat()) t.clear()
      this.project = null
    }
    if (!this.els) return
    for (const t of Object.values(this.els).flat()) t.clear()
    this.els = null
  }
  /** Whether About's words run off its held screen, or null where there is no About. */
  overflows() {
    const text = document.querySelector<HTMLElement>(".about-text")
    return text && text.offsetTop + text.offsetHeight > innerHeight - 14
  }

  /** Whether it is known where things stand on the home page, in a window of this size. */
  knows({ w, h }: View) {
    return this.seen.w === w && this.seen.h === h
  }

  /** How far a project's story has been scrolled, with its words brought in and out to match. */
  tell(y: number) {
    if (!this.project) return null
    const { b, pack } = telling(y / this.vh)
    const { first, parts, end, nav } = this.project
    const start = 1 - smooth(0.03, 0.14, b)
    first.set(start, -40 * smooth(0, 0.16, b))
    parts.forEach((t, i) => {
      const leave = i < 2 ? smooth(i + 0.99, i + 1.09, b) : smooth(0.02, 0.24, pack)
      const come = smooth(i + 0.12, i + 0.24, b)
      t.set(Math.min(come, 1 - leave), 40 * (1 - come) - 40 * leave)
    })
    const over = smooth(0.6, 0.95, pack)
    end.set(over, 40 * (1 - over))
    nav.set(start)
    return { b, pack }
  }
  partTop(i: number) {
    return partAt(i) * this.vh
  }

  /** Give the header a ground of its own while text passes behind it. */
  private behind(text: boolean) {
    if (text !== this.solid) this.header.el.toggleAttribute("data-solid", (this.solid = text))
  }
  /** Tell the header when the big name has left, so that it can say it instead. */
  private gone(name: boolean) {
    if (name !== this.past) this.header.el.toggleAttribute("data-past", (this.past = name))
  }

  measure(view: View) {
    this.vh = view.stage
    this.flow = document.documentElement.classList.contains("flow")
    const text = document.querySelector<HTMLElement>(".tale .project-text")
    if (text) {
      const head = this.header.el.offsetHeight
      const back = document.querySelector<HTMLElement>(".project-back")!
      Object.assign(this.frame, view.tall ? { left: 0, top: back.offsetTop + back.offsetHeight, right: view.w, bottom: text.offsetTop } : { left: 0, top: head, right: text.offsetLeft, bottom: view.stage })
    }
    if (!this.els) return
    this.seen = { w: view.w, h: view.h }
    for (const id of Object.keys(this.top) as Section[]) {
      const el = document.querySelector(`section[data-scene="${id}"]`)!
      this.top[id] = el.getBoundingClientRect().top + scrollY
    }
    this.start = this.top.work
    this.top.work += LEAD * this.vh
    const { hero, names, title } = this.els
    this.gap.top = hero.el.offsetTop + hero.el.offsetHeight
    // To a fraction of a pixel, and without the shift that scrolling adds to all of it.
    const wordsIn = (el: HTMLElement): Box[] => {
      const { left, top } = getComputedStyle(el)
      const frame = el.getBoundingClientRect()
      return [...el.querySelectorAll(".nameplate svg")].map((svg) => {
        const word = svg.getBoundingClientRect()
        return { left: parseFloat(left) + word.left - frame.left, bottom: parseFloat(top) + word.bottom - frame.top, height: word.height }
      })
    }
    this.name = wordsIn(hero.el)
    this.titled = wordsIn(title.el)
    this.gap.bottom = names.el.offsetTop
    this.tour.top = this.header.el.offsetHeight
    this.tour.bottom = Math.min(...this.els.captions.map((t) => t.el.offsetTop))
    this.floor = this.els.roles[0].el.parentElement!.offsetTop
    this.landing = this.flow ? (this.top.about - this.top.experience) / this.vh : EXPERIENCE.hold + ABOUT.in[1]
    const surface = document.querySelector<HTMLElement>('[data-surface="record"]')!.getBoundingClientRect()
    this.spot = { top: surface.top + scrollY, height: surface.height }
    this.text = { top: this.spot.top + surface.height, bottom: this.spot.top + surface.height + this.els.about.el.offsetHeight }
    this.names = [...document.querySelectorAll<HTMLElement>(".place")].map((el, i) => (this.names[i]?.el === el ? this.names[i] : new PlaceName(el)))
    for (const name of this.names) name.measure()
    const told = document.querySelector<HTMLElement>(".told")
    if (told !== (this.told?.el ?? null)) this.told = told && new Text(told)
    const say = this.els.contact.el
    this.words = [...(say.children as HTMLCollectionOf<HTMLElement>)].map(({ offsetLeft: x, offsetTop: y, offsetWidth: w, offsetHeight: h }) => ({ left: say.offsetLeft + x, top: say.offsetTop + y, right: say.offsetLeft + x + w, bottom: say.offsetTop + y + h }))
    this.words.push({ left: 0, top: 0, right: view.w, bottom: this.header.el.offsetHeight })
    this.fan.fit(view.w, view.stage, view.tall, this.header.el.offsetHeight)
    document.querySelector<HTMLElement>(".bands")!.style.setProperty("--largest", `${this.fan.text.toFixed(2)}px`)
    this.lit = true
  }

  read(y: number, view: View): Score {
    const { top, vh } = this
    const w = work.at(y - top.work, vh)
    const v = (y - this.start) / vh
    const e = (y - top.experience) / vh
    const a = (y - top.about) / vh
    const l = (y - top.light) / vh
    const c = (y - top.contact) / vh
    const along = travel(e)
    const about = { enter: ramp(ABOUT.in, a), leave: ramp(ABOUT.leave, a), spot: null } as Score["about"]
    const light = {
      dim: ramp(LIGHT.dim, l),
      aside: ramp(LIGHT.aside, l),
      beam: ramp(LIGHT.beam, l),
      split: ramp(LIGHT.split, l),
      near: smooth(LIGHT.near[0], LIGHT.near[1], l),
      focus: opened(l),
      join: ramp(LIGHT.join, l),
      through: ramp(LIGHT.through, l),
    }
    if (this.flow) {
      about.leave = 0
      const middle = this.spot.top + this.spot.height / 2 - y
      const r = Math.min(view.w * 0.43, this.spot.height * 0.45)
      const near = middle > -r * 1.2 && middle < view.h + r * 1.2
      about.enter = near || light.aside > 0 ? 1 : 0
      about.spot = { x: view.w / 2, y: middle, r }
    }
    this.behind(this.flow && y > this.text.top - this.tour.top && y < this.text.bottom)
    return {
      scene: c > -0.12 ? "contact" : a > -0.2 ? "about" : e > -0.25 ? "experience" : v < OPENING.play ? "opening" : "work",
      opening: clamp(v / OPENING.play),
      held: clamp((v - OPENING.play) / OPENING.rest),
      ...w,
      enter: ramp(EXPERIENCE.in, e),
      along,
      role: journey[clamp(Math.round(pausing(along)), 0, journey.length - 1)],
      hand: ramp([EXPERIENCE.hand, this.landing], e),
      about,
      light,
      tip: ramp(CONTACT.tip, c),
      contact: ramp(CONTACT.in, c),
    }
  }

  paint(s: Score) {
    if (!this.els) return
    const { els } = this
    const p = s.opening
    this.gone(s.unbox > 0.3 || (p > 0.12 && p < 0.96))
    els.title.set(1 - smooth(0.008, 0.045, p))
    els.lines.forEach((t, i) => {
      const [from, to] = SAID[opening][i]
      t.set(Math.min(smooth(from, from + 0.03, p), 1 - smooth(to - 0.025, to, p)), 26 * (1 - smooth(from, from + 0.04, p)) - 26 * smooth(to - 0.03, to, p))
    })
    const here = Math.min(smooth(0, 0.3, s.held), 1 - smooth(0.04, 0.34, s.unbox))
    els.hero.set(here, -70 * smooth(0, 0.4, s.unbox))
    els.names.set(Math.min(smooth(0.1, 0.45, s.held), 1 - smooth(0.02, 0.26, s.unbox)), 30 * (1 - smooth(0.1, 0.5, s.held) + smooth(0, 0.3, s.unbox)))
    els.captions.forEach((t, i) => {
      const d = s.station + s.exit * 1.2 - i
      const here = (1 - smooth(0.17, 0.34, Math.abs(d))) * (i === 0 ? smooth(0.84, 1, s.unbox) : 1)
      t.set(here, d * -90)
    })
    els.stops.set(smooth(0.9, 1, s.unbox) * (1 - smooth(0, 0.25, s.exit)))
    const card = pausing(s.along)
    const leave = smooth(0, 0.13, s.hand)
    els.experience.set(Math.min(smooth(0.5, 0.9, s.enter), 1 - smooth(-0.44, -0.3, s.along)), 30 * (1 - smooth(0.4, 1, s.enter)))
    els.roles.forEach((t, i) => {
      const d = card - i
      // The reader has already come closer to the weave while the card is still leaving.
      const gone = Math.max(smooth(0.02, 0.1, Math.abs(d)), smooth(0, 0.1, weaving(s.along)))
      t.set((1 - gone) * (1 - leave), 0, d * -320)
    })
    els.woven.set(saying(s.along))
    els.straps.set(smooth(0.6, 1, s.enter) * (1 - leave))
    // The next card comes in right over the list, which makes way for it.
    const next = Math.ceil(card) - card
    els.straps.el.toggleAttribute("data-under", next > 0.06 && next < 0.54 && weaving(s.along) < 0.5)
    if (this.flow) els.about.set(1)
    else els.about.set(Math.min(smooth(0.35, 0.95, s.about.enter), 1 - s.about.leave), 46 * (1 - smooth(0.3, 1, s.about.enter)) - 60 * s.about.leave)
    // Nothing but the view while passing through the disc.
    this.header.set(1 - smooth(0.12, 0.3, s.light.through) * (1 - smooth(0.92, 1, s.light.through)))
    const lit = s.light.split > 0 && s.light.join < 1
    if (lit || this.lit) {
      const { rays, open, text } = this.fan
      els.rays.forEach((t, i) => t.set(rays[i], text))
      els.bands.forEach((t, i) => t.set(smooth(0.45, 1, open[i]), (i - s.light.focus) * 46))
      els.hues.set(smooth(0.5, 1, s.light.near) * (1 - smooth(0, 0.5, s.light.join)))
    }
    this.lit = lit
    els.contact.set(smooth(0.12, 0.7, s.contact), 40 * (1 - smooth(0.1, 0.9, s.contact)))
    els.footer.set(smooth(0.45, 0.95, s.contact))
    this.told?.set(smooth(0.6, 1, s.contact))
  }

  /** Put the name of every place in the city over it. */
  mark(marks: readonly Mark[], sign: Area, first: number | null, tall: boolean, dt: number, w: number) {
    // The page draws them a moment after the room is running.
    if (this.names.length !== marks.length) return
    this.names.forEach(({ tag }, i) => {
      const { x, y, front } = marks[i]
      const side = tag.w / 2 + 6
      Object.assign(tag, { x: tall ? clamp(x, side, w - side) : x, y, front })
    })
    // MCX says its name itself. What it is to Veer is only there for someone who points at it.
    const centre = marks.length - 1
    const pointed = first === centre
    const tags = this.names.slice(0, pointed ? marks.length : centre).map((n) => n.tag)
    const room = settle(tags, pointed ? this.words : [...this.words, sign], first)
    this.names.forEach((n, i) => n.set(marks[i].show, room[i] ?? false, dt))
  }

  /** Put each label beside its part of the player. */
  label(labels: Label[]) {
    this.els?.parts.forEach((t, i) => {
      const { show, x, y } = labels[i]
      t.set(show, y, x)
    })
  }

  stationTop(i: number) {
    return this.top.work + work.stationAt(i) * this.vh
  }
  /** `i` counts roles as `content.ts` lists them. */
  roleTop(i: number) {
    return this.top.experience + stopAt(journey.indexOf(i)) * this.vh
  }
  groupTop(i: number) {
    return this.top.light + groupAt(i) * this.vh
  }
  /** Where to scroll so that an element can be seen, or null if it already can. */
  revealing(el: Element, s: Score, y: number): number | null {
    if (this.project) {
      const { b, pack } = telling(y / this.vh)
      if (el.closest(".project-end")) return pack < 1 ? (STORY.length - STORY.hold * 0.5) * this.vh : null
      return el.closest(".project-first, .project-nav") && b > 0.03 && pack < 1 ? 0 : null
    }
    const caption = el.closest(".tour li")
    if (caption) {
      const i = [...caption.parentElement!.children].indexOf(caption)
      return s.unbox < 1 || Math.abs(s.station + s.exit - i) > 0.15 ? this.stationTop(i) : null
    }
    if (el.closest(".hero, .names")) return s.unbox > 0.03 || s.held < 0.5 ? this.top.work - 0.3 * OPENING.rest * this.vh : null
    if (el.closest(".stops")) return s.unbox < 1 ? this.stationTop(0) : null
    if (el.closest(".experience")) return s.enter < 1 ? this.roleTop(journey[0]) : s.hand > 0 ? this.roleTop(journey[journey.length - 1]) : null
    if (el.closest(".about")) return !this.flow && (s.about.enter < 1 || s.about.leave > 0) ? this.top.about + 0.4 * this.vh : null
    const band = el.closest(".band")
    if (band) {
      const i = [...band.parentElement!.children].indexOf(band)
      return this.fan.open[i] < 0.95 ? this.groupTop(i) : null
    }
    if (el.closest(".hues")) return s.light.near < 1 || s.light.join > 0 ? this.groupTop(0) : null
    if (el.closest(".contact")) return s.contact < 1 ? this.top.contact + CONTACT.hold * this.vh : null
    return null
  }
}
