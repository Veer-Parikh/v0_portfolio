import * as THREE from "three"
import type { Fan, LightScore } from "./fan"
import { turn, type View } from "./kit"
import { record } from "./materials"
import type { Seal } from "./lanyard/lanyard"
import { clamp, damp, easeInOut, easeOut, mix, smooth } from "./math"
import type { Prints } from "./prints"

/*
 * The skill disc. It starts as the little foil disc on the last ID card, and in About its rings of text turn
 * beside the introduction. Then the lights go down, it turns side on to be lit, and at last it comes at the
 * reader until its centre hole is all there is.
 */

export type RecordScore = {
  enter: number
  /** How far it has come from the card to its place in About, and where it is on that card, if there is one. */
  hand: number
  seal: Seal | null
  light: LightScore
  /** Set where About scrolls normally: the disc's middle and radius in CSS pixels. */
  spot: { x: number; y: number; r: number } | null
}

const TURNS = [0.011, -0.014, 0.017, -0.021, 0.026, -0.032]
/** Where the light lands, as seen on the disc itself. */
const LANDS = new THREE.Vector3(0.52, -0.07, 0)
const at = new THREE.Vector3()
const facing = new THREE.Quaternion()
const over = new THREE.Quaternion()
/** It is in its place a little before the page is. */
const LANDED = 0.88

export class SkillDisc {
  readonly mesh: THREE.Mesh
  /** Where the hole is on screen, in CSS pixels, while the reader is on the way through it. */
  readonly hole = { x: 0, y: 0, r: 0 }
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

  update(dt: number, view: View, { enter, hand, seal, light, spot }: RecordScore, fan: Fan, lamp: THREE.Vector2, sway: number) {
    const { mesh, u, hole } = this
    const { aside, beam, join, through } = light
    const loose = seal !== null && hand < LANDED
    mesh.visible = (loose ? hand > 0 : enter > 0.001) && through < 1
    if (!mesh.visible) return false

    this.spin = damp(this.spin, sway, 3, dt)
    TURNS.forEach((speed, i) => {
      u.uTurn.value[i] = (u.uTurn.value[i] + speed * dt * (1 + Math.abs(this.spin) * 7)) % 1
      this.lit[i] = damp(this.lit[i], fan.open[i], 9, dt)
      u.uLit.value[i] = this.lit[i]
    })
    this.wave = Math.min(2, this.wave + dt * 0.85)
    u.uPulse.value = this.wave

    // Beside the introduction.
    const e = spot || seal ? 1 : easeOut(clamp(enter))
    let r = spot ? spot.r / view.unit : Math.min(2.18, view.half * 0.4)
    let x = (spot ? view.x(spot.x) : view.half * 0.495) + (1 - e) * (view.half + 3)
    // Where the page has carried it off the top, it waits just out of sight.
    let y = spot ? Math.min(view.y(spot.y), 2.7 + r * 1.2) : 0
    let tip = -0.1 - lamp.y * 0.16
    let yaw = -0.3 + lamp.x * 0.26 - (1 - e) * 1.1

    // Side on, where the beam can reach it.
    const k = easeInOut(clamp(aside))
    const { disc } = fan
    x = mix(x, view.x(disc.x), k)
    y = mix(y, view.y(disc.y), k) + Math.sin(k * Math.PI) * 0.16
    r = mix(r, disc.r / view.unit, k)
    tip = mix(tip, 0.08 - lamp.y * 0.03, k)
    yaw = mix(yaw, (view.tall ? 0.74 : 0.86) + lamp.x * 0.04 - Math.sin(light.focus * 1.1) * 0.05 * light.near, k)

    // Towards the reader, and through the hole.
    const q = clamp(through)
    const go = q * q * (3 - 2 * q)
    const middle = easeInOut(clamp(q / 0.55))
    const cover = (Math.hypot(view.half, 2.7) / 0.15) * 1.12
    mesh.position.set(mix(x, 0, middle), mix(y, 0, middle), 0)
    turn(mesh.quaternion, tip * (1 - middle), yaw * (1 - middle), (1 - e) * -2.6)
    // Growth is even to the eye when the size multiplies rather than adds.
    const size = r * Math.exp(Math.log(cover / r) * go)
    mesh.scale.setScalar(size)
    hole.x = view.px(mesh.position.x)
    hole.y = view.py(mesh.position.y)
    hole.r = q > 0 ? 0.15 * size * view.unit : 0
    u.uFade.value = spot || seal ? 1 : smooth(0, 0.2, enter)
    u.uBeyond.value = smooth(0.02, 0.3, q)
    u.uFoil.value = 0
    u.uBeam.value = beam * (1 - join)
    u.uWords.value = mix(1, 0.15, k) * (1 - smooth(0.62, 0.8, q))
    // Nothing of the card it comes from may stand in front of it.
    ;(mesh.material as THREE.ShaderMaterial).depthTest = !loose
    if (loose) this.leave(seal, hand / LANDED, view.tall)
    return true
  }

  /** On its way from the card to where it has just been put: towards the reader, turning over twice. */
  private leave(seal: Seal, t: number, tall: boolean) {
    const { mesh, u } = this
    const e = easeInOut(clamp(t))
    const out = Math.sin(e * Math.PI)
    const size = mesh.scale.x
    mesh.position.lerpVectors(seal.p, mesh.position, e)
    mesh.position.x -= out * (tall ? 0.1 : 1.15)
    mesh.position.y += out * (tall ? -0.2 : 0.1)
    mesh.position.z += out * 1.7 + smooth(0, 0.2, t) * (1 - e) * 0.45
    facing.copy(seal.q).slerp(mesh.quaternion, e)
    mesh.quaternion.copy(facing).multiply(turn(over, Math.sin(t * Math.PI) * 0.5, e * Math.PI * 4, 0))
    mesh.scale.setScalar(mix(seal.s, size, e ** 1.5))
    u.uFade.value = smooth(0, 0.02, t)
    u.uFoil.value = 1 - smooth(0.24, 0.62, t)
    u.uWords.value *= smooth(0.52, 0.93, t)
    // The colours it had there go on for a while.
    u.uBeam.value = (1 - smooth(0.46, 0.98, t)) * 0.75
  }

  /** Where the light lands, in CSS pixels. */
  landing(camera: THREE.Camera, view: View, out: { x: number; y: number }) {
    this.mesh.updateMatrixWorld()
    at.copy(LANDS).applyMatrix4(this.mesh.matrixWorld).project(camera)
    out.x = (at.x * 0.5 + 0.5) * view.w
    out.y = (0.5 - at.y * 0.5) * view.h
  }
}
