import { clamp, easeInOut } from "./math"

/** Seconds a colour takes to cross the screen, and how much faster it goes with another behind it. */
const CROSSING = 0.95
const HURRY = 2.5
/** It starts some way off screen, and does not come into sight until this far through the crossing. */
const UNSEEN = 0.24

/**
 * The colour of a project's room. A new one sweeps in from the side its project lies on. If the
 * reader asks for another before it has crossed, it turns back, or hurries on with the next one
 * behind it: the screen never changes colour all at once.
 */
export class Sweep {
  /** The colour being covered, and the one covering it. */
  under: string
  over: string
  /** Where it comes from: 1 is the right, -1 the left. */
  side = 1
  private t = 1
  private next: { room: string; side: number }

  constructor(room: string) {
    this.under = this.over = room
    this.next = { room, side: 1 }
  }
  /** Share of the way across. */
  get spread() {
    return easeInOut(this.t)
  }
  /** Be this colour already. */
  set(room: string) {
    this.under = this.over = room
    this.next = { room, side: 1 }
    this.t = 1
  }
  to(room: string, side: number) {
    this.next = { room, side }
  }
  /** Returns whether it is still on its way. */
  update(dt: number) {
    const { room, side } = this.next
    if (this.t >= 1) {
      if (room === this.over) return false
      this.under = this.over
      this.t = 0
    }
    if (this.t < UNSEEN) {
      this.over = room
      this.side = side
    }
    const pace = room === this.over ? 1 : room === this.under ? -1 : HURRY
    this.t = clamp(this.t + (dt * pace) / CROSSING)
    return true
  }
}
