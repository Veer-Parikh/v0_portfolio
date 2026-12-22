import * as THREE from "three"
import { turn, type View } from "./kit"
import { record } from "./materials"
import { clamp, damp, easeInOut, easeOut, mix, smooth } from "./math"
import type { Prints } from "./prints"

/*
 * The skill disc. In About its rings of text turn beside the introduction; then it comes at
 * the reader until its centre hole is all there is, and in Contact it is a planet's rings.
 */

export type RecordScore = {
  enter: number
  /** Travel towards and through the hole. */
  through: number
  contact: number
  /** Set where the section scrolls normally: the disc's middle and radius in CSS pixels. */
  spot: { x: number; y: number; r: number } | null
}

const tilt = new THREE.Quaternion()
const TURNS = [0.011, -0.014, 0.017, -0.021, 0.026, -0.032]

export class SkillDisc {
  readonly mesh: THREE.Mesh
  private u: Record<string, THREE.IUniform>
  private lit = [0, 0, 0, 0, 0, 0]
  private wave = 2
  private spin = 0

  constructor(prints: Prints) {
    const material = record(prints.of("rings"))
    this.u = material.uniforms
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.04, 2.04), material)
    this.mesh.renderOrder = 8
    this.mesh.frustumCulled = false
    this.mesh.visible = false
  }

  /** Send light outwards through the rings. */
  pulse() {
    this.wave = 0.1
  }

  update(dt: number, view: View, score: RecordScore, track: number | null, lamp: THREE.Vector2, sway: number) {
    const { mesh, u } = this
    const night = score.through >= 0.985
    const shown = night ? score.contact > 0.001 : score.enter > 0.001
    mesh.visible = shown
    if (!shown) return false

    this.spin = damp(this.spin, sway, 3, dt)
    TURNS.forEach((speed, i) => {
      u.uTurn.value[i] = (u.uTurn.value[i] + speed * dt * (1 + Math.abs(this.spin) * 7)) % 1
      this.lit[i] = damp(this.lit[i], track === i ? 1 : 0, 9, dt)
      u.uLit.value[i] = this.lit[i]
    })
    this.wave = Math.min(2, this.wave + dt * 0.85)
    u.uPulse.value = this.wave

    if (night) {
      // A thin line on the horizon tips open into a set of rings.
      const e = easeInOut(clamp(score.contact))
      const size = view.tall ? view.half * 2.5 : Math.min(view.half * 1.12, 7.4)
      mesh.position.set(view.half * (view.tall ? 0.35 : 0.2), view.tall ? -1.3 : -2.7, -1.2)
      turn(mesh.quaternion, -1.571 + e * (view.tall ? 0.5 : 0.34) + lamp.y * 0.05 * e, 0, 0)
      mesh.quaternion.premultiply(turn(tilt, 0, 0, mix(0.02, view.tall ? 0.45 : 0.13, e) + lamp.x * 0.03))
      mesh.scale.setScalar(size * mix(0.7, 1, e))
      u.uFade.value = smooth(0, 0.35, score.contact)
      u.uBeyond.value = 0
      u.uGlow.value = 1
      u.uWords.value = 0.42
      return true
    }

    const e = score.spot ? 1 : easeOut(clamp(score.enter))
    const r = score.spot ? score.spot.r / view.unit : Math.min(2.18, view.half * 0.4)
    const x = score.spot ? view.x(score.spot.x) : view.half * 0.495
    const y = score.spot ? view.y(score.spot.y) : 0
    const q = clamp(score.through)
    const go = q * q * (3 - 2 * q)
    const cover = (Math.hypot(view.half, 2.7) / 0.15) * 1.12
    const from = score.spot && q > 0 ? 0.08 : r
    const middle = score.spot && q > 0 ? 1 : easeInOut(clamp(q / 0.55))
    mesh.position.set(mix(x + (1 - e) * (view.half + 3), 0, middle), mix(y, 0, middle), 0)
    const still = 1 - middle
    turn(
      mesh.quaternion,
      (-0.1 - lamp.y * 0.16) * still,
      (-0.3 + lamp.x * 0.26 - (1 - e) * 1.1) * still,
      (1 - e) * -2.6,
    )
    // Growth is even to the eye when the size multiplies rather than adds.
    mesh.scale.setScalar(from * Math.exp(Math.log(cover / from) * go))
    u.uFade.value = score.spot ? 1 : smooth(0, 0.2, score.enter)
    u.uBeyond.value = smooth(0.02, 0.3, q)
    u.uGlow.value = 0
    u.uWords.value = 1 - smooth(0.62, 0.8, q)
    return true
  }
}
