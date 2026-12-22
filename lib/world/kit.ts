import * as THREE from "three"
import { easeInOut } from "./math"

export type Pose = { p: THREE.Vector3; q: THREE.Quaternion; s: number }
export const newPose = (): Pose => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1 })
export function copyPose(to: Pose, from: Pose) {
  to.p.copy(from.p)
  to.q.copy(from.q)
  to.s = from.s
  return to
}
export function mixPose(out: Pose, a: Pose, b: Pose, t: number) {
  out.p.lerpVectors(a.p, b.p, t)
  out.q.slerpQuaternions(a.q, b.q, t)
  out.s = a.s + (b.s - a.s) * t
  return out
}
const euler = new THREE.Euler(0, 0, 0, "YXZ")
export const turn = (q: THREE.Quaternion, x: number, y: number, z: number) => q.setFromEuler(euler.set(x, y, z))

/** Distance from the camera to the plane where one world unit is `unit` CSS pixels. */
export const DISTANCE = 8
/** Height of that plane in world units, whatever the window size. */
export const TALL = 5.4

export class View {
  w = 1
  h = 1
  /** Height the page is laid out for: the viewport with the browser's bars showing. */
  stage = 1
  unit = 1
  half = 1
  /** Portrait: words go under the objects instead of beside them. */
  tall = false

  resize(w: number, h: number, stage: number, portrait: boolean) {
    this.w = w
    this.h = h
    this.stage = stage
    this.unit = h / TALL
    this.half = w / this.unit / 2
    this.tall = portrait
  }
  /** CSS pixels to world units on the z = 0 plane, and back from any depth. */
  x(px: number) {
    return (px - this.w / 2) / this.unit
  }
  y(px: number) {
    return (this.h / 2 - px) / this.unit
  }
  px(x: number, z = 0) {
    return this.w / 2 + (x * this.unit * DISTANCE) / (DISTANCE - z)
  }
  py(y: number, z = 0) {
    return this.h / 2 - (y * this.unit * DISTANCE) / (DISTANCE - z)
  }
}

type Plan = {
  seconds?: number
  delay?: number
  /** Bulge of the path at its midpoint. */
  arc?: [number, number, number]
  /** Radians the path winds round the target on the way in. */
  swirl?: number
  /** Whole turns about each axis on the way. */
  tumble?: [number, number, number]
  ease?: (t: number) => number
}

const offset = new THREE.Vector3()
const spin = new THREE.Quaternion()
const FORWARD = new THREE.Vector3(0, 0, 1)

/**
 * Carries an object from wherever it is to a target that may itself be moving. It keeps the
 * speed it had when it was redirected, so a journey can be interrupted at any moment.
 */
export class Flight {
  readonly pose = newPose()
  private from = newPose()
  private last = new THREE.Vector3()
  private speed = new THREE.Vector3()
  private drift = new THREE.Vector3()
  private t = 1
  private plan: Plan = {}

  get flying() {
    return this.t < 1
  }
  /** Share of the journey done, from 0 to 1, which stays at 0 through its delay. */
  get progress() {
    return Math.max(0, this.t)
  }
  start(plan: Plan = {}) {
    copyPose(this.from, this.pose)
    this.drift.copy(this.speed)
    this.plan = plan
    this.t = -(plan.delay ?? 0) / (plan.seconds ?? 1)
  }
  /** Begin somewhere else, for objects that enter from off stage. */
  enter(pose: Pose, plan: Plan = {}) {
    copyPose(this.pose, pose)
    this.last.copy(pose.p)
    this.speed.set(0, 0, 0)
    this.start(plan)
  }
  /** Drop any journey: be at the target from now on. */
  settle() {
    this.t = 1
  }
  update(target: Pose, dt: number) {
    const { pose, from, drift, plan } = this
    if (this.t < 1) {
      this.t = Math.min(1, this.t + dt / (plan.seconds ?? 1))
      from.p.addScaledVector(drift, dt)
      drift.multiplyScalar(Math.exp(-7 * dt))
    }
    if (this.t >= 1) copyPose(pose, target)
    else if (this.t <= 0) copyPose(pose, from)
    else {
      const e = (plan.ease ?? easeInOut)(this.t)
      offset.subVectors(from.p, target.p)
      if (plan.swirl) offset.applyAxisAngle(FORWARD, plan.swirl * e)
      pose.p.copy(target.p).addScaledVector(offset, 1 - e)
      const bulge = 4 * e * (1 - e)
      if (plan.arc) {
        pose.p.x += plan.arc[0] * bulge
        pose.p.y += plan.arc[1] * bulge
        pose.p.z += plan.arc[2] * bulge
      }
      pose.q.slerpQuaternions(from.q, target.q, e)
      if (plan.tumble) {
        const [x, y, z] = plan.tumble
        const a = Math.PI * 2 * e
        pose.q.multiply(turn(spin, x * a, y * a, z * a))
      }
      pose.s = from.s + (target.s - from.s) * e
    }
    if (dt > 0) {
      this.speed.subVectors(pose.p, this.last).divideScalar(dt)
      if (this.speed.lengthSq() > 900) this.speed.setLength(30)
    }
    this.last.copy(pose.p)
    return pose
  }
}

export function applyPose(o: THREE.Object3D, pose: Pose, scale = 1) {
  o.position.copy(pose.p)
  o.quaternion.copy(pose.q)
  o.scale.setScalar(Math.max(1e-4, pose.s * scale))
}
