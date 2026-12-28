import { roles } from "../content"
import { opening } from "../opening"
import { projects } from "../projects"
import { SAID } from "./cues"
import { ABOUT, clamp, CONTACT, EXPERIENCE, LEAD, OPENING, partAt, riding, roleAt, smooth, STORY, telling, timeline } from "./math"
import type { View } from "./kit"
import type { Box } from "./nameplate"
import type { Label } from "./opening"

/*
 * Reads the page's scroll position into a score the room plays from, and moves the page's own
 * text in step. Layout is measured only when it can have changed, never while scrolling.
 */

export const work = timeline(projects.length)

type Section = "work" | "experience" | "about" | "contact"
export type Scene = Section | "opening"
export type Score = {
  scene: Scene
  /** How far the opening has played, and then how far the page has moved while the shelf holds still. */
  opening: number
  held: number
  unbox: number
  station: number
  exit: number
  enter: number
  leave: number
  role: number
  /** Which floor is level with the reader's eyes, and how far the passes are aside for the building. */
  ride: number
  aside: number
  about: { enter: number; leave: number; through: number; spot: { x: number; y: number; r: number } | null }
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
  leave: 0,
  role: 0,
  ride: -1.5,
  aside: 0,
  about: { enter: 0, leave: 0, through: 0, spot: null },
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

const ramp = (range: readonly [number, number], v: number) => clamp((v - range[0]) / (range[1] - range[0]))

export class Page {
  private header = new Text(document.querySelector<HTMLElement>(".site-header")!)
  private top: Record<Section, number> = { work: 0, experience: 0, about: 0, contact: 0 }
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
    about: Text
    contact: Text
    footer: Text
  } | null = null
  /** Gap left for the shelf, in CSS pixels from the top of the screen. The name's feet, or the words under it. */
  readonly gap = { top: 0, bottom: 1 }
  /** Gap left for the tour between the header and the tallest caption. */
  readonly tour = { top: 0, bottom: 1 }
  /** Where the words of Veer's name are drawn above the shelf, and on the title. */
  name: Box[] = []
  titled: Box[] = []
  /** Size of the window all of these were measured in. */
  private seen = { w: 0, h: 0 }
  /** Top of the text under the passes on phones, in CSS pixels. */
  rack = 1
  /** The part of the window the passes share with their building. */
  readonly hall = { left: 0, top: 0, right: 1, bottom: 1 }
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
      experience: find(".experience-text"),
      about: find(".about-text"),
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
    const list = this.els.experience.el
    this.rack = list.offsetTop
    Object.assign(this.hall, { top: this.tour.top, right: view.w }, view.tall ? { left: 0, bottom: list.offsetTop } : { left: list.offsetLeft + list.offsetWidth, bottom: view.stage })
    const surface = document.querySelector<HTMLElement>('[data-surface="record"]')!.getBoundingClientRect()
    this.spot = { top: surface.top + scrollY, height: surface.height }
    this.text = { top: this.spot.top + surface.height, bottom: this.spot.top + surface.height + this.els.about.el.offsetHeight }
  }

  read(y: number, view: View): Score {
    const { top, vh } = this
    const w = work.at(y - top.work, vh)
    const v = (y - this.start) / vh
    const e = (y - top.experience) / vh
    const a = (y - top.about) / vh
    const c = (y - top.contact) / vh
    const about = { enter: ramp(ABOUT.in, a), leave: ramp(ABOUT.leave, a), through: ramp(ABOUT.through, a), spot: null } as Score["about"]
    if (this.flow) {
      about.through = clamp((c + 1.2) / 1.17)
      about.leave = 0
      const middle = this.spot.top + this.spot.height / 2 - y
      const r = Math.min(view.w * 0.43, this.spot.height * 0.45)
      const near = middle > -r * 1.2 && middle < view.h + r * 1.2
      about.enter = near || about.through > 0 ? 1 : 0
      about.spot = { x: view.w / 2, y: middle, r }
    }
    this.behind(this.flow && y > this.text.top - this.tour.top && y < this.text.bottom)
    return {
      scene: c > -0.12 ? "contact" : a > -0.2 ? "about" : e > -0.25 ? "experience" : v < OPENING.play ? "opening" : "work",
      opening: clamp(v / OPENING.play),
      held: clamp((v - OPENING.play) / OPENING.rest),
      ...w,
      enter: ramp(EXPERIENCE.in, e),
      leave: ramp(EXPERIENCE.out, e),
      role: clamp(Math.floor((e - EXPERIENCE.first) / EXPERIENCE.step), 0, roles.length - 1),
      ...riding(e, roles.length),
      about,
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
    els.experience.set(Math.min(smooth(0.42, 0.95, s.enter), 1 - smooth(0, 0.4, s.leave)), 46 * (1 - smooth(0.3, 1, s.enter)) - 60 * smooth(0, 0.5, s.leave))
    if (this.flow) els.about.set(1)
    else els.about.set(Math.min(smooth(0.35, 0.95, s.about.enter), 1 - s.about.leave), 46 * (1 - smooth(0.3, 1, s.about.enter)) - 60 * s.about.leave)
    // Nothing but the view while passing through the disc.
    this.header.set(1 - smooth(0.12, 0.3, s.about.through) * (1 - smooth(0.92, 1, s.about.through)))
    els.contact.set(smooth(0.12, 0.7, s.contact), 40 * (1 - smooth(0.1, 0.9, s.contact)))
    els.footer.set(smooth(0.45, 0.95, s.contact))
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
  roleTop(i: number) {
    return this.top.experience + roleAt(i) * this.vh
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
    if (el.closest(".experience")) return s.enter < 1 || s.leave > 0 ? this.roleTop(0) : null
    if (el.closest(".about")) return !this.flow && (s.about.enter < 1 || s.about.leave > 0) ? this.top.about + 0.4 * this.vh : null
    if (el.closest(".contact")) return s.contact < 1 ? this.top.contact + CONTACT.hold * this.vh : null
    return null
  }
}
