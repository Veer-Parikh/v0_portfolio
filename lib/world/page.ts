import { projects } from "../projects"
import { ABOUT, clamp, CONTACT, EXPERIENCE, roleAt, smooth, timeline } from "./math"
import type { View } from "./kit"
import type { Box } from "./nameplate"

/*
 * Reads the page's scroll position into a score the room plays from, and moves the page's own
 * text in step. Layout is measured only when it can have changed, never while scrolling.
 */

export const work = timeline(projects.length)

export type Scene = "work" | "experience" | "about" | "contact"
export type Score = {
  scene: Scene
  unbox: number
  station: number
  exit: number
  enter: number
  leave: number
  role: number
  about: { enter: number; leave: number; through: number; spot: { x: number; y: number; r: number } | null }
  contact: number
}

export const startScore = (): Score => ({
  scene: "work",
  unbox: 0,
  station: 0,
  exit: 0,
  enter: 0,
  leave: 0,
  role: 0,
  about: { enter: 0, leave: 0, through: 0, spot: null },
  contact: 0,
})

/** Something on the page that fades and slides. Writes a style only when it changes. */
class Text {
  private o = -1
  private y = NaN
  constructor(readonly el: HTMLElement) {}
  set(opacity: number, shift = 0) {
    const o = Math.round(clamp(opacity) * 100) / 100
    const y = o === 0 ? 0 : Math.round(shift * 2) / 2
    if (o !== this.o) {
      this.el.style.opacity = String(o)
      if (o > 0.4 !== this.o > 0.4 || this.o < 0) this.el.toggleAttribute("data-off", o <= 0.4)
      this.o = o
    }
    if (y !== this.y) {
      this.el.style.transform = y ? `translate3d(0,${y}px,0)` : ""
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
  private top: Record<Scene, number> = { work: 0, experience: 0, about: 0, contact: 0 }
  private vh = 1
  private spot = { top: 0, height: 0 }
  /** Where the About text starts and ends, for when it scrolls past the header. */
  private text = { top: 0, bottom: 0 }
  private solid = false
  private past = false
  private flow = false
  private els: {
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
  /** Where the words of Veer's name are drawn when the page is at the top. */
  name: Box[] = []
  /** Size of the window all of these were measured in. */
  private seen = { w: 0, h: 0 }
  /** Top of the text under the passes on phones, in CSS pixels. */
  rack = 1
  private project = false

  /** Find this page's elements. Nothing to do anywhere but home. */
  collect() {
    const home = document.querySelector(".home")
    this.project = document.querySelector(".project") !== null
    if (!home) {
      this.els = null
      this.header.set(1)
      this.behind(false)
      return
    }
    const find = (s: string) => new Text(home.querySelector<HTMLElement>(s)!)
    this.els = {
      hero: find(".hero"),
      names: find(".names"),
      captions: [...home.querySelectorAll<HTMLElement>(".tour li")].map((el) => new Text(el)),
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
    if (!this.els) return
    const { captions, ...rest } = this.els
    for (const t of [...captions, ...Object.values(rest)]) t.clear()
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

  /** How far a project's page has been scrolled. Its case goes with it. */
  depth(y: number) {
    return this.project ? y : 0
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
    if (!this.els) return
    this.seen = { w: view.w, h: view.h }
    for (const id of Object.keys(this.top) as Scene[]) {
      const el = document.querySelector(`section[data-scene="${id}"]`)!
      this.top[id] = el.getBoundingClientRect().top + scrollY
    }
    const { hero, names } = this.els
    this.gap.top = hero.el.offsetTop + hero.el.offsetHeight
    // To a fraction of a pixel, and without the shift that scrolling adds to all of it.
    const { left, top } = getComputedStyle(hero.el)
    const frame = hero.el.getBoundingClientRect()
    this.name = [...hero.el.querySelectorAll(".nameplate svg")].map((svg) => {
      const word = svg.getBoundingClientRect()
      return { left: parseFloat(left) + word.left - frame.left, bottom: parseFloat(top) + word.bottom - frame.top, height: word.height }
    })
    this.gap.bottom = names.el.offsetTop
    this.tour.top = this.header.el.offsetHeight
    this.tour.bottom = Math.min(...this.els.captions.map((t) => t.el.offsetTop))
    this.rack = this.els.experience.el.offsetTop
    const surface = document.querySelector<HTMLElement>('[data-surface="record"]')!.getBoundingClientRect()
    this.spot = { top: surface.top + scrollY, height: surface.height }
    this.text = { top: this.spot.top + surface.height, bottom: this.spot.top + surface.height + this.els.about.el.offsetHeight }
  }

  read(y: number, view: View): Score {
    const { top, vh } = this
    const w = work.at(y - top.work, vh)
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
      scene: c > -0.12 ? "contact" : a > -0.2 ? "about" : e > -0.25 ? "experience" : "work",
      ...w,
      enter: ramp(EXPERIENCE.in, e),
      leave: ramp(EXPERIENCE.out, e),
      role: clamp(Math.floor((e - EXPERIENCE.first) / EXPERIENCE.step), 0, 5),
      about,
      contact: ramp(CONTACT.in, c),
    }
  }

  paint(s: Score) {
    if (!this.els) return
    const { els } = this
    this.gone(s.unbox > 0.3)
    els.hero.set(1 - smooth(0.04, 0.34, s.unbox), -70 * smooth(0, 0.4, s.unbox))
    els.names.set(1 - smooth(0.02, 0.26, s.unbox), 30 * smooth(0, 0.3, s.unbox))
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

  stationTop(i: number) {
    return this.top.work + work.stationAt(i) * this.vh
  }
  roleTop(i: number) {
    return this.top.experience + roleAt(i) * this.vh
  }
  /** Where to scroll so that an element can be seen, or null if it already can. */
  revealing(el: Element, s: Score): number | null {
    const caption = el.closest(".tour li")
    if (caption) {
      const i = [...caption.parentElement!.children].indexOf(caption)
      return s.unbox < 1 || Math.abs(s.station + s.exit - i) > 0.15 ? this.stationTop(i) : null
    }
    if (el.closest(".hero, .names")) return s.unbox > 0.03 ? this.top.work : null
    if (el.closest(".stops")) return s.unbox < 1 ? this.stationTop(0) : null
    if (el.closest(".experience")) return s.enter < 1 || s.leave > 0 ? this.roleTop(0) : null
    if (el.closest(".about")) return !this.flow && (s.about.enter < 1 || s.about.leave > 0) ? this.top.about + 0.4 * this.vh : null
    if (el.closest(".contact")) return s.contact < 1 ? this.top.contact + CONTACT.hold * this.vh : null
    return null
  }
}
