import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import { test } from "node:test"
import { Color, InstancedBufferAttribute, Mesh, type ShaderMaterial, Texture, Vector2, Vector3 } from "three"
import { roles } from "../lib/content.ts"
import { View } from "../lib/world/kit.ts"
import { clamp, EXPERIENCE, riding, roleAt } from "../lib/world/math.ts"
import { PASS, Passes } from "../lib/world/passes.ts"
import type { Prints } from "../lib/world/prints.ts"

/** Enough of a page to paint a sign on. */
const brush = new Proxy({}, { get: (_, k) => (k === "measureText" ? () => ({ width: 100 }) : () => {}), set: () => true })
Object.assign(globalThis, {
  document: { body: {}, createElement: () => ({ getContext: () => brush }) },
  getComputedStyle: () => ({ fontFamily: "sans-serif" }),
})
const load = async () => ({ ...(await import("../lib/world/floors/tower.ts")), ...(await import("../lib/world/floors/house.ts")) })

const SCREENS = [
  ["a laptop", 1366, 650],
  ["a phone", 390, 844],
] as const
const HALL = { left: 560, top: 62, right: 1366, bottom: 650 }
const PHONE = { left: 0, top: 56, right: 390, bottom: 560 }

function screen(w: number, h: number) {
  const view = new View()
  view.resize(w, h, h, w < h)
  return { view, hall: view.tall ? PHONE : HALL }
}

test("the ride only ever goes down, and stops at every floor for its role", async () => {
  const { STORIES } = await load()
  assert.equal(roles.length, STORIES, "one floor for every role")
  let last = -Infinity
  for (let v = 0; v <= EXPERIENCE.hold; v += 0.005) {
    const { ride, aside } = riding(v, roles.length)
    assert.ok(ride >= last - 1e-9, `went back up at ${v}`)
    assert.ok(aside >= 0 && aside <= 1)
    last = ride
  }
  roles.forEach((role, i) => {
    for (const off of [-0.12, 0, 0.12]) assert.deepEqual(riding(roleAt(i) + off * EXPERIENCE.step, roles.length), { aside: 1, ride: i }, role.id)
  })
  assert.equal(riding(EXPERIENCE.in[1], roles.length).aside, 0, "the cards are one large bunch when they drop in")
  assert.equal(riding(EXPERIENCE.out[0], roles.length).aside, 0, "and again before they are pulled up")
})

test("there is a picture of every pass and its floor for the plain page", () => {
  for (const { id } of roles) for (const file of [`pass-${id}`, `floor-${id}`, `dark/floor-${id}`]) assert.ok(existsSync(`public/stills/${file}.webp`), file)
})

for (const [name, w, h] of SCREENS) {
  test(`every floor opens for its pass and plays without anything getting lost, on ${name}`, async () => {
    const { Tower, STORIES } = await load()
    const { view, hall } = screen(w, h)
    const tower = new Tower()
    await tower.furnish()
    tower.fit(view, hall, view.tall ? 0 : 800)
    const meshes: Mesh[] = []
    tower.set.floor.traverse((o) => void (o instanceof Mesh && meshes.push(o)))
    let time = 0
    const run = (seconds: number, ride: number) => {
      for (let i = 0; i < seconds * 30; i++) tower.update(1 / 30, (time += 1 / 30), ride, true)
    }
    run(2, 0)
    for (let i = 0; i < STORIES; i++) {
      assert.ok(tower.asks === i, "waits to be opened")
      assert.ok(tower.set.lit.value[i] < 0.01, "dark until then")
      tower.tap(i)
      for (let k = 0; k < 8; k++) {
        run(1.5, i)
        tower.set.floor.updateMatrixWorld()
        const said = `${roles[i].id} after ${(k + 1) * 1.5} s`
        assert.ok(tower.door.toArray().every(Number.isFinite), said)
        for (const m of meshes) {
          assert.ok(m.matrixWorld.elements.every(Number.isFinite), `${said}: something is nowhere`)
          for (const a of Object.values(m.geometry.attributes)) if (a instanceof InstancedBufferAttribute) assert.ok((a.array as Float32Array).every(Number.isFinite), `${said}: one of many is nowhere`)
          for (const u of Object.values((m.material as ShaderMaterial).uniforms)) if (typeof u.value === "number") assert.ok(Number.isFinite(u.value), `${said}: a setting is not a number`)
        }
      }
      assert.equal(tower.asks, null, "opened")
      assert.ok(tower.set.lit.value[i] > 0.99, "the lights are on")
      for (let r = i; r < Math.min(i + 1, STORIES - 1); r += 0.05) run(1 / 30, r)
    }
    run(0.5, 0)
    assert.ok(tower.asks === 0, "a floor that was left can be opened again")
    assert.equal(tower.update(1 / 30, time, STORIES + 1, true), false, "gone after the street")
  })
}

test("exactly as many people as the content says are at the school", async () => {
  const { default: School, USERS } = await import("../lib/world/floors/school.ts")
  const { House } = await load()
  assert.equal(USERS, 5000)
  assert.equal(new School(new House(6), new Color("#fff")).count, USERS)
})

/** The four corners of a pass. */
const corners = ({ root }: Passes["items"][number]) =>
  [
    [-0.5, 0],
    [0.5, 0],
    [0.5, 1],
    [-0.5, 1],
  ].map(([u, v]) => new Vector3(u * PASS[0], -0.09 - v * PASS[1], 0).applyMatrix4(root.matrix))
/** How far from its nearest edge one pass is cut through by the outline of another. */
function cut(a: Passes["items"][number], b: Passes["items"][number]) {
  const inverse = a.root.matrix.clone().invert()
  const q = corners(b).map((p) => p.applyMatrix4(inverse))
  let deepest = 0
  q.forEach((s, i) => {
    const t = q[(i + 1) % 4]
    if (s.z * t.z >= 0) return
    const at = s.clone().lerp(t, s.z / (s.z - t.z))
    deepest = Math.max(deepest, Math.min(PASS[0] / 2 - Math.abs(at.x), -0.09 - at.y, at.y + 0.09 + PASS[1]))
  })
  return deepest
}

for (const [name, w, h] of SCREENS)
  for (const way of [1, -1])
    test(`the pass at the front is never cut through or flung about, going ${way > 0 ? "down" : "up"} on ${name}`, () => {
      const { view, hall } = screen(w, h)
      const passes = new Passes({ of: () => ({ value: new Texture() }) } as unknown as Prints)
      passes.fit(view, 62, -1.2, hall)
      const door = new Vector3(view.tall ? -1.6 : 1.4, view.tall ? -1 : 0, -1)
      const lamp = new Vector2()
      let role = 0
      let was = 0
      let taps = 0
      const step = () => {
        passes.update(1 / 60, { enter: 1, leave: 0, role, aside: 1 }, lamp, 0, door)
        if (passes.tapped !== null) {
          assert.equal(passes.tapped, role)
          taps++
        }
      }
      const watch = (seconds: number, doing: string) => {
        for (let f = 0; f < seconds * 60; f++) {
          step()
          passes.items.forEach((p, i) => {
            const tilt = (Math.acos(clamp(p.frame.y[1])) * 180) / Math.PI
            assert.ok(tilt < 20, `${roles[i].id} tips ${tilt.toFixed(0)} degrees while ${doing}`)
          })
          // First the one that leaves is in front, then the one that comes. The rest swap places behind them, out of sight.
          const seen = doing === "tapping" ? [role] : f < 12 ? [was] : f < 24 ? [was, role] : [role]
          for (const i of seen)
            passes.items.forEach((p, j) => {
              if (i === j) return
              const deep = Math.max(cut(passes.items[i], p), cut(p, passes.items[i]))
              assert.ok(deep < 0.05, `${roles[i].id} and ${roles[j].id} are ${deep.toFixed(2)} into each other ${(f / 60).toFixed(2)} s into ${doing}`)
            })
        }
      }
      for (let f = 0; f < 180; f++) step()
      for (let k = 0; k < roles.length + 1; k++) {
        assert.ok(passes.fronts(role))
        passes.reach(role)
        watch(1.4, "tapping")
        assert.equal(taps, k + 1)
        was = role
        role = (role + way + roles.length) % roles.length
        watch(1.6, "turning")
      }
    })
