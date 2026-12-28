import * as THREE from "three"
import type { View } from "../kit"
import { clamp, damp, easeInOut, easeOut } from "../math"
import { Aim, type Frame, type Tale, type Telling } from "./set"

/*
 * Tells the projects' stories. A world is fetched and built when its project is asked for, grows out
 * of the case once that has opened, and packs itself back in when the reader gets to the end or leaves.
 */

const BUILD: (() => Promise<Telling>)[] = [
  () => import("./educonnect"),
  () => import("./floodsight"),
  () => import("./ims"),
  () => import("./nexgate"),
  () => import("./educare"),
  () => import("./mindlink"),
  () => import("./websec"),
]

export type Page = {
  /** How far the story has been scrolled, and then how much of the world is back in the case. */
  b: number
  pack: number
}

export class Teller {
  private made = new Map<number, Tale>()
  private asked = new Set<number>()
  private near: number | null = null
  private tale: Tale | null = null
  /** Whose world it is, or -1. */
  index = -1
  /** Out of the case, from 0 to 1. */
  private out = 0
  private page: Page = { b: 0, pack: 0 }
  private aim = new Aim()
  /** How far the visitor has turned the world, and how fast it is going. */
  private yaw = 0
  private speed = 0
  held = false
  private wander = new THREE.Vector2()
  private renderer: THREE.WebGLRenderer
  private wake: () => void

  constructor(renderer: THREE.WebGLRenderer, wake: () => void) {
    this.renderer = renderer
    this.wake = wake
  }

  /** Fetch the code of a project's world, for when it is likely to be asked for. */
  fetch(i: number | null) {
    if (i === null || this.near === i) return
    this.near = i
    BUILD[i]().catch(() => {})
  }
  /** Get a project's world ready. */
  private async want(i: number) {
    if (this.asked.has(i)) return
    this.asked.add(i)
    try {
      const { default: World, before } = await BUILD[i]()
      await Promise.all([document.fonts.ready, before?.()])
      const tale = new World()
      await tale.set.prepare(this.renderer)
      this.made.set(i, tale)
      this.wake()
    } catch (error) {
      // The case is still there to look at.
      console.warn("This project's world could not be built.", error)
      this.asked.delete(i)
    }
  }

  /** How much of the world is showing, and so how far the case is out of the way. */
  get shown() {
    return this.tale ? easeInOut(this.out) * (1 - easeInOut(this.page.pack)) : 0
  }
  drag(px: number, seconds: number) {
    this.yaw += px * 0.0045
    this.speed = clamp((px * 0.0045) / seconds, -5, 5)
  }

  /**
   * `i` is the project being shown, if any, `ready` is when its case is open, and `page` is there while
   * its page is the one on screen. Returns whether anything is moving.
   */
  update(dt: number, i: number | null, ready: boolean, page: Page | null, look: { view: View; frame: Frame; lamp: THREE.Vector2; time: number; hand: boolean }) {
    if (i !== null) this.want(i)
    if (this.index !== i && this.out === 0) {
      this.tale = i === null ? null : (this.made.get(i) ?? null)
      this.index = this.tale ? i! : -1
      this.page = { b: 0, pack: 0 }
      this.yaw = this.speed = 0
    }
    const here = this.tale !== null && this.index === i
    if (here && page) this.page = page
    if (!here) this.out = clamp(this.out - dt / 0.55)
    else if (ready || this.out > 0) this.out = clamp(this.out + dt / 1.5)
    const { tale } = this
    if (!tale || this.shown <= 0) return this.out > 0 && this.out < 1

    if (!this.held) {
      this.yaw = damp(this.yaw + this.speed * dt, 0, 0.9, dt)
      this.speed *= Math.exp(-3 * dt)
    }
    const { view, frame, lamp, time, hand } = look
    const { b } = this.page
    const beat = { dt, time, b, tall: view.tall, lamp, hand }
    tale.update(beat)

    // The camera is there before the part begins to play out.
    const k = Math.min(2, Math.floor(b))
    this.aim.between(tale.shots[k], tale.shots[k + 1], easeInOut(clamp((b - k) / 0.62)))
    tale.shot?.(beat, this.aim)
    this.wander.lerp(hand ? lamp : this.wander.clone().set(Math.sin(time * 0.31) * 0.5, Math.sin(time * 0.23) * 0.4), 1 - Math.exp(-3 * dt))
    this.aim.yaw += -this.yaw + this.wander.x * 0.1
    this.aim.tip = clamp(this.aim.tip + this.wander.y * 0.05, 0.03, 1.5)
    tale.set.aim(this.aim, view, frame)

    // The lamp hangs over whatever the pointer is at.
    const { camera } = tale.set
    camera.updateMatrixWorld()
    const reach = this.aim.wide
    tale.set.lamp.value
      .set(lamp.x * reach * 1.3, lamp.y * this.aim.high, 0)
      .applyQuaternion(camera.quaternion)
      .add(at.set(this.aim.x, this.aim.y + reach * 0.45, this.aim.z))
      .addScaledVector(at.set(0, 0, 1).applyQuaternion(camera.quaternion), reach * 0.55)
    return true
  }

  render() {
    const shown = this.shown
    if (this.tale && shown > 0) this.tale.set.render(this.renderer, shown < 1 ? easeOut(shown) : 1)
  }
  dispose() {
    for (const t of this.made.values()) t.set.dispose()
  }
}
const at = new THREE.Vector3()
