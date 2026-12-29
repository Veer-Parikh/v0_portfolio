import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import { test } from "node:test"
import { PerspectiveCamera, Quaternion, Texture, Vector2, Vector3 } from "three"
import { journey, roles } from "../lib/content.ts"
import { straps } from "../lib/rooms.ts"
import { DISTANCE, View } from "../lib/world/kit.ts"
import { Lanyard, PASS } from "../lib/world/lanyard/lanyard.ts"
import { acrossAt, CLIP, follow, LANE, PARTS, pausing, RIBBONS, RING, saying, sweep, upAt } from "../lib/world/lanyard/plan.ts"
import { EXPERIENCE, stopAt, travel } from "../lib/world/math.ts"
import type { Prints } from "../lib/world/prints.ts"
import { SkillDisc } from "../lib/world/record.ts"

const SCREENS = [
  ["a laptop", 1366, 650],
  ["a wide screen", 1920, 960],
  ["a phone", 390, 844],
  ["a small phone", 360, 640],
] as const
const prints = { of: () => ({ value: new Texture() }) } as unknown as Prints
function screen(w: number, h: number) {
  const view = new View()
  view.resize(w, h, h, w < h)
  return view
}
const ways = Array.from({ length: RIBBONS }, (_, k) => sweep(k))
const point = (a: Float32Array, s: number) => new Vector3(a[s * 3], a[s * 3 + 1], a[s * 3 + 2])

test("every role has a ribbon, a room and a card, and the last one is the job Veer has now", () => {
  assert.equal(journey.length, RIBBONS)
  assert.deepEqual([...journey].sort(), roles.map((_, i) => i))
  assert.equal(roles[journey[RIBBONS - 1]].id, "mcx")
  assert.deepEqual(straps.map((r) => r.name), journey.map((i) => roles[i].org))
  for (const { id } of roles) assert.ok(existsSync(`public/stills/pass-${id}.webp`), id)
  for (const file of ["weave", "dark/weave"]) assert.ok(existsSync(`public/stills/${file}.webp`), file)
})

test("the reader only ever goes forward, and stands still at every card", () => {
  let last = -Infinity
  for (let v = -1; v <= EXPERIENCE.hold; v += 0.005) {
    const t = travel(v)
    assert.ok(t >= last - 1e-9, `went back at ${v}`)
    last = t
  }
  for (let k = 0; k < RIBBONS; k++) for (const off of [-0.08, 0, 0.08]) assert.equal(pausing(travel(stopAt(k) + off)), k, roles[journey[k]].id)
  assert.equal(pausing(travel(EXPERIENCE.hand)), RIBBONS - 1, "at the last card when its disc comes off")
})

test("what is said about the weave has the screen for itself, for long enough to be read", () => {
  let held = 0
  for (let v = 0; v <= EXPERIENCE.hold; v += 0.01) {
    const card = pausing(travel(v))
    const near = Math.min(...journey.map((_, k) => Math.abs(card - k)))
    if (saying(travel(v)) > 0.02) assert.ok(near > 0.095, `over a role at ${v.toFixed(2)}`)
    if (saying(travel(v)) > 0.95) held += 0.01
  }
  assert.ok(held > 0.45, `${held.toFixed(2)} screens`)
})

test("ribbons run without a jump or a fold, and each goes through the clip of its card", () => {
  ways.forEach((way, k) => {
    let clip = Infinity
    for (let s = 0; s <= PARTS; s++) {
      const p = point(way.at, s)
      clip = Math.min(clip, p.distanceTo(new Vector3(acrossAt(k), upAt(k) + RING, CLIP.z)))
      const across = point(way.across, s)
      assert.ok(Math.abs(across.length() - 1) < 1e-3 && Math.abs(across.dot(point(way.along, s))) < 1e-3, `${k} is bent at ${s}`)
      assert.ok(way.wide[s] > 0.1, `${k} is pinched at ${s}`)
      if (!s) continue
      assert.ok(p.distanceTo(point(way.at, s - 1)) < 0.14, `${k} jumps at ${s}`)
      assert.ok(across.dot(point(way.across, s - 1)) > 0.6, `${k} flips over at ${s}`)
    }
    assert.ok(clip < 0.06, `${k} misses its clip by ${clip.toFixed(3)}`)
  })
})

test("the first five end side by side, exactly where the last begins", () => {
  const last = ways[RIBBONS - 1]
  const start = point(last.at, 0)
  for (let k = 0; k < RIBBONS - 1; k++) {
    // The end of a lane, a little past the seam.
    let s = PARTS
    while (ways[k].at[s * 3] > start.x) s--
    const lane = (2 - LANE[k]) * (last.wide[0] / (RIBBONS - 1))
    assert.ok(Math.abs(ways[k].at[s * 3 + 1] - start.y - lane) < 0.02, `${k} is not in its lane`)
    assert.ok(Math.abs(ways[k].wide[s] - last.wide[0] / (RIBBONS - 1)) < 0.01, `${k} is not as wide as its lane`)
  }
  assert.deepEqual([...LANE].sort(), [0, 1, 2, 3, 4])
})

test("nothing sudden happens to the reader on the way", () => {
  for (const [name, w, h] of SCREENS) {
    const view = screen(w, h)
    const [eye, look, before] = [new Vector3(), new Vector3(), new Vector3()]
    for (let v = -0.5; v < EXPERIENCE.hold; v += 0.004) {
      follow(travel(v), { side: 1.9, away: DISTANCE, up: 0.15 }, view.half, view.tall, eye, look)
      if (v > -0.49) assert.ok(eye.distanceTo(before) < 0.26, `${name}: jumped ${eye.distanceTo(before).toFixed(2)} at ${v.toFixed(2)}`)
      before.copy(eye)
    }
  }
})

for (const [name, w, h] of SCREENS) {
  test(`cards hang clear of the words, and the little disc becomes the big one, on ${name}`, async () => {
    const view = screen(w, h)
    const lanyard = await Lanyard.make(prints, async () => {})
    const [header, floor] = [view.tall ? 60 : 70, view.tall ? h * 0.66 : h * 0.5]
    lanyard.fit(view, header, floor)
    const camera = new PerspectiveCamera(((2 * Math.atan(2.7 / DISTANCE)) * 180) / Math.PI, w / h)
    camera.position.z = DISTANCE
    camera.updateMatrixWorld()
    const lamp = new Vector2(0.2, 0.2)
    const at = (v: number, hand = 0) => lanyard.update(1 / 60, { enter: 1, along: travel(v), hand }, lamp, 0)
    for (let v = -0.5; v < 0; v += 0.01) at(v)
    for (let k = 0; k < RIBBONS; k++) {
      for (let f = 0; f < 150; f++) at(stopAt(k))
      const grip = lanyard.pick(rayTo(camera, lanyard, k))
      assert.equal(grip?.i, k, `card ${k} can be taken hold of`)
      const [left, right, top, bottom] = edges(lanyard, k, camera, w, h)
      assert.ok(right < w + 2, `card ${k} goes off the side: ${right.toFixed(0)}`)
      if (view.tall) assert.ok(left > -2 && bottom < floor + 6, `card ${k} is over the words: ${bottom.toFixed(0)} > ${floor.toFixed(0)}`)
      else assert.ok(left > w * 0.5, `card ${k} is over the words: ${left.toFixed(0)}`)
      assert.ok(top > header, `card ${k} is under the header: ${top.toFixed(0)}`)
      assert.ok(bottom < h, `card ${k} is cut off: ${bottom.toFixed(0)}`)
    }

    const disc = new SkillDisc(prints)
    const light = { dim: 0, aside: 0, beam: 0, split: 0, near: 0, focus: 0, join: 0, through: 0 } as never
    const spot = null
    const place = (hand: number, enter: number, seal: unknown = lanyard.seal) =>
      disc.update(1 / 60, view, { enter, hand, seal: seal as never, light, spot }, { open: [0, 0, 0, 0, 0, 0], disc: { x: 0, y: 0, r: 1 } } as never, lamp, 0)
    at(EXPERIENCE.hand)
    place(1e-4, 0)
    assert.ok(disc.mesh.visible && disc.mesh.position.distanceTo(lanyard.seal.p) < 0.02, "it starts on the card")
    assert.ok(Math.abs(disc.mesh.scale.x - lanyard.seal.s) < 0.01, "as large as the one printed there")
    assert.ok(disc.mesh.quaternion.angleTo(lanyard.seal.q) < 0.02, "and facing the same way")
    const before = new Vector3().copy(disc.mesh.position)
    for (let i = 1; i <= 200; i++) {
      at(EXPERIENCE.hand, i / 200)
      place(i / 200, 1)
      assert.ok(disc.mesh.position.distanceTo(before) < 0.35, `it jumps at ${i / 200}`)
      before.copy(disc.mesh.position)
    }
    const [p, q, s] = [disc.mesh.position.clone(), new Quaternion().copy(disc.mesh.quaternion), disc.mesh.scale.x]
    place(1, 1, null)
    assert.ok(p.distanceTo(disc.mesh.position) < 0.02 && q.angleTo(disc.mesh.quaternion) < 0.02 && Math.abs(s - disc.mesh.scale.x) < 0.01, "it ends exactly where About wants it")
    lanyard.dispose()
  })
}

/** The corners of a card on screen, in CSS pixels. */
function edges(lanyard: Lanyard, k: number, camera: PerspectiveCamera, w: number, h: number) {
  const root = lanyard.group.children[k * 4 + 2]
  const corners = [-0.5, 0.5].flatMap((x) => [0, -PASS[1] - 0.09].map((y) => new Vector3(x * PASS[0], y, 0).applyMatrix4(root.matrixWorld).project(camera)))
  const [xs, ys] = [corners.map((c) => ((c.x + 1) / 2) * w), corners.map((c) => ((1 - c.y) / 2) * h)]
  return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
}
function rayTo(camera: PerspectiveCamera, lanyard: Lanyard, k: number) {
  const target = new Vector3(0, -1.3, 0).applyMatrix4(lanyard.group.children[k * 4 + 2].matrixWorld)
  return { origin: camera.position.clone(), direction: target.sub(camera.position).normalize() } as never
}
