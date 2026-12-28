/*
 * A strap with a flat pass hanging from it. Position-based dynamics with many tiny
 * steps, so a hard throw stays stable. Units are world units and seconds.
 *
 * Nodes 0..LINKS are the strap (0 is the fixed anchor, LINKS is the clip). Two more
 * nodes are the pass's bottom corners; with the clip they form a rigid triangle.
 */
const LINKS = 8
const H = 1 / 600
const GRAVITY = 30
const DRAG = 0.6
/** How much harder the air holds back a fast sideways swing: hung on the rack, and just thrown. */
const AIR = 1.5
const AIR_THROWN = 0.1
/** Share of the anchor's own movement given to everything that hangs from it. */
const CARRY = 0.35
const LEFT = LINKS + 1
const RIGHT = LINKS + 2

export type Frame = { origin: number[]; x: number[]; y: number[]; z: number[] }

export class Rope {
  readonly links = LINKS
  /** Direction the pass wants to face, in radians around the vertical. */
  facing = 0
  /** 1 just after being thrown by hand, falling to 0 as it becomes part of the rack again. */
  loose = 0
  /** Extra air in the way. */
  calm = 0
  length: number
  readonly width: number
  readonly height: number
  readonly p = new Float64Array((LINKS + 3) * 3)
  private q = new Float64Array((LINKS + 3) * 3)
  private v = new Float64Array((LINKS + 3) * 3)
  private goal = [0, 0, 0]
  private grab: { at: [number, number, number]; w: [number, number, number] } | null = null
  private spare = 0

  constructor(size: { length: number; width: number; height: number }) {
    this.length = size.length
    this.width = size.width
    this.height = size.height
  }

  anchor(x: number, y: number, z: number) {
    this.goal[0] = x
    this.goal[1] = y
    this.goal[2] = z
  }

  /** Hang straight down from the anchor, at rest. */
  reset() {
    const { p, goal } = this
    for (let i = 0; i <= LINKS; i++) this.set(i, goal[0], goal[1] - (this.length * i) / LINKS, goal[2])
    const y = goal[1] - this.length - this.height
    this.set(LEFT, goal[0] - this.width / 2, y, goal[2])
    this.set(RIGHT, goal[0] + this.width / 2, y, goal[2])
    this.q.set(p)
    this.v.fill(0)
  }

  /** Hold a point of the pass (u across from the middle, v down from the clip, both 0 to 1 scale) at a target. */
  pull(x: number, y: number, z: number, u: number, v: number) {
    this.grab = { at: [x, y, z], w: [1 - v, v / 2 - u, v / 2 + u] }
  }
  release() {
    this.grab = null
  }
  get held() {
    return this.grab !== null
  }

  /** Move all of it, anchor and pass, without giving it any speed. */
  carry(x: number, y: number, z: number) {
    const by = [x, y, z]
    for (let i = 0; i < this.p.length; i++) this.p[i] += by[i % 3]
  }

  /** Add velocity to the pass. */
  push(x: number, y: number, z: number) {
    for (const i of [LINKS, LEFT, RIGHT]) {
      this.v[i * 3] += x
      this.v[i * 3 + 1] += y
      this.v[i * 3 + 2] += z
    }
  }

  top(): [number, number, number] {
    const o = LINKS * 3
    return [this.p[o], this.p[o + 1], this.p[o + 2]]
  }

  /** Clip position and the pass's own axes. */
  frame(out: Frame) {
    const { p } = this
    const a = LINKS * 3,
      l = LEFT * 3,
      r = RIGHT * 3
    let xl = 0,
      yl = 0
    for (let k = 0; k < 3; k++) {
      out.origin[k] = p[a + k]
      out.x[k] = p[r + k] - p[l + k]
      out.y[k] = p[a + k] - (p[l + k] + p[r + k]) / 2
      xl += out.x[k] ** 2
      yl += out.y[k] ** 2
    }
    xl = 1 / Math.sqrt(xl)
    yl = 1 / Math.sqrt(yl)
    for (let k = 0; k < 3; k++) {
      out.x[k] *= xl
      out.y[k] *= yl
    }
    const { x, y, z } = out
    z[0] = x[1] * y[2] - x[2] * y[1]
    z[1] = x[2] * y[0] - x[0] * y[2]
    z[2] = x[0] * y[1] - x[1] * y[0]
    return out
  }

  step(dt: number) {
    this.spare += Math.min(dt, 0.05)
    while (this.spare >= H) {
      this.spare -= H
      this.sub()
    }
  }

  private set(i: number, x: number, y: number, z: number) {
    this.p[i * 3] = x
    this.p[i * 3 + 1] = y
    this.p[i * 3 + 2] = z
  }

  private axes: Frame = { origin: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }

  private sub() {
    const { p, q, v, goal } = this
    // The strap has no twist of its own, so a soft spring turns the pass to face the room.
    const { z } = this.frame(this.axes)
    const yaw = Math.atan2(z[0], z[2])
    let error = (this.facing - yaw) % (Math.PI * 2)
    if (error > Math.PI) error -= Math.PI * 2
    if (error < -Math.PI) error += Math.PI * 2
    let rate = 0
    for (let k = 0; k < 3; k++) rate += (v[LEFT * 3 + k] - v[RIGHT * 3 + k]) * z[k]
    rate /= this.width
    const twist = ((44 * error - 3.6 * rate) * H * this.width) / 2

    const air = AIR + (AIR_THROWN - AIR) * this.loose
    q.set(p)
    // The anchor glides to its goal so moving the rack never snaps a strap.
    for (let k = 0; k < 3; k++) {
      const move = (goal[k] - p[k]) * 0.1
      p[k] += move
      for (let i = 1; i <= RIGHT; i++) {
        p[i * 3 + k] += move * CARRY
        q[i * 3 + k] += move * CARRY
      }
    }
    for (let i = 1; i <= RIGHT; i++) {
      const o = i * 3
      if (i === LEFT) for (let k = 0; k < 3; k++) v[o + k] += twist * z[k]
      if (i === RIGHT) for (let k = 0; k < 3; k++) v[o + k] -= twist * z[k]
      v[o + 1] -= GRAVITY * H
      const calm = Math.exp(-(DRAG + this.calm + air * Math.hypot(v[o], v[o + 2])) * H)
      v[o] *= calm
      v[o + 1] *= Math.exp(-DRAG * H)
      v[o + 2] *= calm
      for (let k = 0; k < 3; k++) p[o + k] += v[o + k] * H
    }

    const give = this.grab ? 1.16 : 1
    const link = (this.length / LINKS) * give
    const side = Math.hypot(this.width / 2, this.height)
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < LINKS; i++) this.join(i, i + 1, link, true)
      // No node may be further from the anchor than its share of strap: kills stretch in one go.
      for (let i = 1; i <= LINKS; i++) this.leash(i, link * i)
      if (this.grab) this.hold()
      this.join(LINKS, LEFT, side, false)
      this.join(LINKS, RIGHT, side, false)
      this.join(LEFT, RIGHT, this.width, false)
    }
    for (let i = 3; i < p.length; i++) v[i] = (p[i] - q[i]) / H
  }

  /** Strap nodes are light, the pass is heavy, the anchor does not move. */
  private mobility(i: number) {
    return i === 0 ? 0 : i < LINKS ? 1 : 0.22
  }

  private join(a: number, b: number, rest: number, slack: boolean) {
    const { p } = this
    const i = a * 3,
      j = b * 3
    const dx = p[j] - p[i],
      dy = p[j + 1] - p[i + 1],
      dz = p[j + 2] - p[i + 2]
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6
    if (slack && d <= rest) return
    const wa = this.mobility(a),
      wb = this.mobility(b)
    const k = (d - rest) / d / (wa + wb)
    p[i] += dx * k * wa
    p[i + 1] += dy * k * wa
    p[i + 2] += dz * k * wa
    p[j] -= dx * k * wb
    p[j + 1] -= dy * k * wb
    p[j + 2] -= dz * k * wb
  }

  private leash(i: number, reach: number) {
    const { p } = this
    const o = i * 3
    const dx = p[o] - p[0],
      dy = p[o + 1] - p[1],
      dz = p[o + 2] - p[2]
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz)
    if (d <= reach) return
    const k = reach / d
    p[o] = p[0] + dx * k
    p[o + 1] = p[1] + dy * k
    p[o + 2] = p[2] + dz * k
  }

  private hold() {
    const { p, grab } = this
    if (!grab) return
    const at = [LINKS * 3, LEFT * 3, RIGHT * 3]
    const sum = grab.w[0] ** 2 + grab.w[1] ** 2 + grab.w[2] ** 2
    for (let k = 0; k < 3; k++) {
      const now = grab.w[0] * p[at[0] + k] + grab.w[1] * p[at[1] + k] + grab.w[2] * p[at[2] + k]
      const move = ((grab.at[k] - now) * 0.06) / sum
      for (let n = 0; n < 3; n++) p[at[n] + k] += move * grab.w[n]
    }
  }
}
