import { CROSSING, reachedAt } from "./sweep"

const COLOURS = ["color", "backgroundColor", "borderTopColor", "borderBottomColor"] as const
type Point = { x: number; y: number }

/** The least time something takes to turn, in seconds, however small it is. */
const QUICK = 0.12

function lookOf(el: Element) {
  const { color, backgroundColor, borderTopColor, borderBottomColor } = getComputedStyle(el)
  return { color, backgroundColor, borderTopColor, borderBottomColor }
}
const hasWords = (el: Element) => [...el.childNodes].some((n) => n instanceof Text && n.data.trim())

/**
 * The page's side of a change of lights. Everything in sight keeps its old colours until the change
 * sweeping through the room gets to it, and turns while the edge passes over.
 */
export class Words {
  private turning = new Map<Element, Animation>()
  private from: Point = { x: 0, y: 0 }
  private reach = 1
  private share = 0

  /** A change is about to spread from this point, for this many pixels. */
  begin(from: Point, reach: number) {
    this.done()
    this.from = { ...from }
    this.reach = reach
    this.share = 0
  }
  /**
   * Have these turn from the colours that `before` gives them to the ones that `after` does.
   * The page puts on both for a moment, to be looked at, and keeps the second.
   */
  turn(which: string, before: () => void, after: () => void) {
    const root = document.documentElement
    const all = [...document.querySelectorAll(which)]
    for (const el of all) {
      this.turning.get(el)?.cancel()
      this.turning.delete(el)
    }
    // Without the page's own fades, or it would still show older colours here.
    root.toggleAttribute("data-turning", true)
    const seen = all.flatMap((el) => {
      const box = el.getBoundingClientRect()
      return box.width > 1 && box.bottom > 0 && box.top < innerHeight ? [{ el, box }] : []
    })
    before()
    const old = seen.map(({ el }) => lookOf(el))
    after()
    const now = seen.map(({ el }) => lookOf(el))
    root.toggleAttribute("data-turning", false)

    const { x, y } = this.from
    seen.forEach(({ el, box }, i) => {
      // Words take the colour of what they are in, so only the innermost need to be told.
      const own = COLOURS.filter((c) => old[i][c] !== now[i][c] && (c !== "color" || hasWords(el)))
      if (!own.length) return
      const near = Math.hypot(Math.max(box.left - x, x - box.right, 0), Math.max(box.top - y, y - box.bottom, 0))
      const far = Math.hypot(Math.max(x - box.left, box.right - x), Math.max(y - box.top, box.bottom - y))
      const [start, end] = [near, far].map((d) => reachedAt(Math.min(1, d / this.reach)) * CROSSING)
      const seconds = Math.max(QUICK, end - start)
      const turning = el.animate(Object.fromEntries(own.map((c) => [c, [old[i][c], now[i][c]]])), {
        delay: ((start + end - seconds) / 2) * 1000,
        duration: seconds * 1000,
        fill: "both",
      })
      turning.pause()
      this.turning.set(el, turning)
    })
    this.at(this.share)
  }
  /** Show things as they are when the sweep is this far through its crossing, forwards or back. */
  at(share: number) {
    this.share = share
    for (const t of this.turning.values()) t.currentTime = share * CROSSING * 1000
  }
  /** Leave everything as the page has it now. */
  done() {
    for (const t of this.turning.values()) t.cancel()
    this.turning.clear()
  }
}
