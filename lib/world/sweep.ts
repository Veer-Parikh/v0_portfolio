import { clamp, easeInOut } from "./math"

/** Seconds a change takes to cross the screen, and how much faster it goes with another behind it. */
export const CROSSING = 0.95
const HURRY = 2.5

/** How far through the crossing it reaches something that is this share of the way across. */
export const reachedAt = (share: number) => (share < 0.5 ? Math.cbrt(share / 4) : 1 - Math.cbrt(2 * (1 - share)) / 2)

/**
 * A change that sweeps across the screen: from one project's room to another's, or from light to
 * dark. If the reader asks for another before it has crossed, it turns back, or hurries on with the
 * next one behind it: the screen never changes all at once.
 */
export class Sweep<T> {
  /** What is being covered, and what is covering it. */
  under: T
  over: T
  /** Where it comes from: 1 is the right, -1 the left. */
  side = 1
  private t = 1
  private next: { to: T; side: number }
  private unseen: number

  /** It can start some way off screen, and not come into sight until it is `unseen` through the crossing. */
  constructor(first: T, unseen = 0.24) {
    this.under = this.over = first
    this.next = { to: first, side: 1 }
    this.unseen = unseen
  }
  /** Share of the way across. */
  get spread() {
    return easeInOut(this.t)
  }
  /** Be this already. */
  set(to: T) {
    this.under = this.over = to
    this.next = { to, side: 1 }
    this.t = 1
  }
  to(to: T, side: number) {
    this.next = { to, side }
  }
  /** Returns whether it is still on its way. */
  update(dt: number) {
    const { to, side } = this.next
    if (this.t >= 1) {
      if (to === this.over) return false
      this.under = this.over
      this.t = 0
    }
    if (this.t <= this.unseen) {
      this.over = to
      this.side = side
    }
    // Turned back before it could be seen.
    if (this.over === this.under) this.t = 1
    const pace = to === this.over ? 1 : to === this.under ? -1 : HURRY
    this.t = clamp(this.t + (dt * pace) / CROSSING)
    return true
  }
}
