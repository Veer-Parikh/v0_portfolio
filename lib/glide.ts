/*
 * Smooths wheel scrolling and animates jumps, driven by the room's frame loop so the page
 * and the objects always move together. Touch, keyboard, scrollbar and find-in-page stay
 * native. Nothing here runs unless the room does.
 */
import { clamp } from "./world/math"

let running = false
let wheel = false
let y = 0
let target = 0
let limit = 0
let jump: { from: number; to: number; t: number; seconds: number } | null = null

const measure = () => {
  limit = Math.max(0, document.documentElement.scrollHeight - innerHeight)
}
const place = (v: number) => {
  y = v
  scrollTo(0, v)
}

function onWheel(e: WheelEvent) {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return
  e.preventDefault()
  if (!wheel) y = target = scrollY
  jump = null
  wheel = true
  const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? innerHeight : 1
  target = clamp(target + e.deltaY * unit, 0, limit)
}
// Anything else that scrolls (keys, scrollbar, a finger) takes over from the glide.
function onScroll() {
  if ((wheel || jump) && Math.abs(scrollY - y) > 3) {
    wheel = false
    jump = null
  }
}
const interrupt = () => {
  jump = null
}

export const glide = {
  start() {
    if (running) return
    running = true
    measure()
    addEventListener("wheel", onWheel, { passive: false })
    addEventListener("scroll", onScroll, { passive: true })
    addEventListener("touchstart", interrupt, { passive: true })
    addEventListener("keydown", interrupt)
  },
  stop() {
    running = wheel = false
    jump = null
    removeEventListener("wheel", onWheel)
    removeEventListener("scroll", onScroll)
    removeEventListener("touchstart", interrupt)
    removeEventListener("keydown", interrupt)
  },
  measure,
  /** Forget any glide in progress, for example after changing page. */
  settle() {
    wheel = false
    jump = null
    measure()
  },
  tick(dt: number) {
    if (jump) {
      jump.t = Math.min(1, jump.t + dt / jump.seconds)
      const t = jump.t
      place(jump.from + (jump.to - jump.from) * (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2))
      if (t === 1) jump = null
    } else if (wheel) {
      const next = y + (target - y) * (1 - Math.exp(-dt * 9.5))
      wheel = Math.abs(target - next) > 0.35
      place(wheel ? next : target)
    }
  },
  to(top: number) {
    measure()
    const from = scrollY
    const to = clamp(top, 0, limit)
    wheel = false
    if (!running) return scrollTo(0, to)
    y = from
    jump = { from, to, t: 0, seconds: clamp(0.7 + Math.abs(to - from) / 4200, 0.7, 2.4) }
  },
  toAnchor(id: string) {
    const el = id ? document.getElementById(id) : null
    this.to(el ? el.getBoundingClientRect().top + scrollY : 0)
  },
}
