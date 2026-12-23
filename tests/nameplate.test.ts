import assert from "node:assert/strict"
import { test } from "node:test"
import { Mesh, Ray, Vector2, Vector3 } from "three"
import { words } from "../lib/lettering.ts"
import type { Theme } from "../lib/theme.ts"
import { Collection } from "../lib/world/collection.ts"
import { Flight, newPose, View } from "../lib/world/kit.ts"
import { gapUnder, Nameplate } from "../lib/world/nameplate.ts"
import type { Prints } from "../lib/world/prints.ts"
import { Sweep } from "../lib/world/sweep.ts"

const FRAME = 1 / 60
const HIGH = 180
const BOXES = [
  { left: 64.5, bottom: 329.25, height: HIGH },
  { left: 640, bottom: 329.25, height: HIGH },
]

/** The name behind the shelf in a laptop-sized window, with one disc somewhere in the room. */
function room() {
  const view = new View()
  view.resize(1366, 650, 650, false)
  const name = new Nameplate()
  name.fit(view, BOXES)
  const now = { unbox: 0, home: true, pointer: null as Vector2 | null, cases: [{ discMove: new Flight() }], lights: new Sweep<Theme>("light", 0) }
  const rest = newPose()
  /** Let time pass. Returns whether anything was still moving at the end of it. */
  const wait = (seconds: number, each?: (t: number) => void) => {
    let moving = false
    for (let i = 1; i <= Math.round(seconds / FRAME); i++) {
      each?.(i * FRAME)
      now.cases[0].discMove.update(rest, FRAME)
      now.lights.update(FRAME)
      moving = name.update(FRAME, view, now)
    }
    return moving
  }
  const letters = name.group.children.flatMap((word) => word.children) as Mesh[]
  const lean = () => letters.map((m) => m.rotation.x)
  const { uRun } = (letters[0].material as never as { uniforms: { uRun: { value: Vector2 } } }).uniforms
  /** How far light has run along the grooves, as they are by day and in the dark. */
  const light = {
    get value() {
      return uRun.value.x
    },
    get dark() {
      return uRun.value.y
    },
  }
  return { view, name, now, rest, wait, letters, lean, light }
}
const most = (v: number[]) => Math.max(...v.map(Math.abs))
/** Half-way up the letters, as the pointer is measured: 1 at the top of the window, -1 at the bottom. */
const MIDDLE = 1 - (BOXES[0].bottom - HIGH / 2) / 325

test("the name stands exactly where the page has drawn it", () => {
  const { view, name, wait, letters } = room()
  wait(FRAME)
  name.group.updateMatrixWorld(true)
  const v = new Vector3()
  let n = 0
  words.forEach((w, row) =>
    w.letters.forEach((l) => {
      const [xs, ys]: number[][] = [[], []]
      const mesh = letters[n++]
      for (const { geometry, matrixWorld } of [mesh, ...mesh.children] as Mesh[]) {
        const { position, normal } = geometry.attributes
        for (let i = 0; i < position.count; i++) {
          if (normal.getZ(i) < 0.9) continue
          v.fromBufferAttribute(position as never, i).applyMatrix4(matrixWorld)
          xs.push(view.px(v.x, v.z))
          ys.push(view.py(v.y, v.z))
        }
      }
      const { left, bottom } = BOXES[row]
      // The front face stops just short of the outline, where its edge is taken off.
      const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.016 * HIGH, `${l.char}: ${a.toFixed(1)}, not ${b.toFixed(1)}`)
      near(Math.min(...xs), left + l.x * HIGH)
      near(Math.max(...xs), left + (l.x + l.wide) * HIGH)
      near(Math.max(...ys), bottom)
      if (/[VPikh]/.test(l.char)) near(Math.min(...ys), bottom - HIGH)
    }),
  )
  assert.equal(n, 10)
})

test("the shelf comes up to the letters' feet in a window of any shape", () => {
  const shelf = new Collection({ of: () => ({ value: null }) } as unknown as Prints)
  const v = new Vector3()
  for (const [w, h, feet, bottom] of [[1366, 650, 326, 558], [1920, 950, 430, 832], [1100, 800, 297, 711], [1280, 600, 312, 513], [2560, 1300, 545, 1170]]) {
    const view = new View()
    view.resize(w, h, h, false)
    shelf.fit(view, gapUnder(view.y(feet), view.y(bottom)), view.y(bottom), 2, -2)
    shelf.update(FRAME, view, { unbox: 0, station: 0, exit: 0 }, new Vector2(), false)
    const { root } = shelf.cases[shelf.nearest(3)]
    root.updateMatrixWorld(true)
    let top = h
    root.traverse((o) => {
      const at = (o as Mesh).geometry?.attributes.position
      for (let i = 0; i < (at?.count ?? 0); i++) {
        v.fromBufferAttribute(at as never, i).applyMatrix4(o.matrixWorld)
        top = Math.min(top, view.py(v.y, v.z))
      }
    })
    const hidden = (feet - top) / h
    assert.ok(hidden > 0 && hidden < 0.012, `${w} by ${h}: feet at ${feet}, shelf from ${top.toFixed(1)}`)
  }
})

test("the name has a shadow where there is floor to see, and none where it would only be a line", () => {
  const drawn = (w: number, h: number, boxes: typeof BOXES) => {
    const { view, name, wait } = room()
    view.resize(w, h, h, h > w)
    name.fit(view, boxes)
    wait(FRAME)
    const strengths: number[] = []
    name.shadows({ floor: (...a: number[]) => strengths.push(a[5]) } as never, view)
    return strengths
  }
  assert.deepEqual(drawn(1366, 650, BOXES), [], "a laptop: the letters' feet are level with the eye")
  const phone = drawn(390, 844, [
    { left: 20, bottom: 168, height: 97 },
    { left: 20, bottom: 276, height: 97 },
  ])
  assert.equal(phone.length, 2, "a phone: one for each word")
  assert.ok(Math.min(...phone) > 0.2, phone.join(" "))
})

test("a disc flying through the name rocks the letter it passes, which then settles", () => {
  const { now, rest, wait, letters, lean } = room()
  wait(4)
  assert.ok(most(lean()) < 0.01, "everything stands still first")
  const from = newPose()
  const behind = letters[1].getWorldPosition(new Vector3())
  from.p.set(behind.x, behind.y + 0.5, -20)
  rest.p.set(behind.x, behind.y + 0.5, 3)
  now.cases[0].discMove.enter(from, { seconds: 0.4 })
  const furthest = letters.map(() => 0)
  wait(0.7, () => lean().forEach((a, i) => (furthest[i] = Math.max(furthest[i], Math.abs(a)))))
  assert.ok(furthest[1] > 0.08, `the letter in its way leans ${furthest[1].toFixed(3)}`)
  assert.ok(furthest[8] < 0.01, `one at the other end leans ${furthest[8].toFixed(3)}`)
  assert.equal(wait(5), false, "and the room can rest again")
  assert.ok(most(lean()) < 0.01)
})

test("a pointer drawn quickly across the name rocks it, and a slow one does not", () => {
  for (const [seconds, rocks] of [[0.35, true], [9, false]] as const) {
    const { now, wait, lean } = room()
    now.pointer = new Vector2(-1, MIDDLE)
    wait(4)
    let furthest = 0
    wait(seconds, (t) => {
      now.pointer!.x = -1 + (2 * t) / seconds
      furthest = Math.max(furthest, most(lean()))
    })
    assert.equal(furthest > 0.05, rocks, `${seconds} s: ${furthest.toFixed(3)}`)
  }
})

test("a pointer that crosses the name between two frames still knocks every letter on its way", () => {
  const { now, wait, lean } = room()
  now.pointer = new Vector2(-1, MIDDLE)
  wait(4)
  now.pointer.x = 1
  const furthest = lean().map(() => 0)
  wait(0.4, () => lean().forEach((a, i) => (furthest[i] = Math.max(furthest[i], Math.abs(a)))))
  assert.ok(Math.min(...furthest) > 0.05, furthest.map((a) => a.toFixed(2)).join(" "))
})

test("a pointer that comes back somewhere else has not crossed what lies between", () => {
  const { now, wait, lean } = room()
  now.pointer = new Vector2(-1, MIDDLE)
  wait(4)
  now.pointer = null
  wait(0.1)
  now.pointer = new Vector2(1, MIDDLE)
  wait(0.2)
  assert.ok(most(lean()) < 0.001)
})

test("nothing that happens while the name is out of sight shows when it is back", () => {
  const { now, wait, lean } = room()
  now.pointer = new Vector2(-1, MIDDLE)
  wait(4)
  now.unbox = 0.6
  wait(0.3, (t) => (now.pointer!.x = -1 + t * 6))
  now.unbox = 0
  let furthest = 0
  wait(0.3, () => (furthest = Math.max(furthest, most(lean()))))
  assert.ok(furthest < 0.01, furthest.toFixed(3))
})

test("a tap rocks the letter under it and leaves the rest alone", () => {
  const { name, wait, letters, lean } = room()
  wait(4)
  name.group.updateMatrixWorld(true)
  const eye = new Vector3(0, 0, 8)
  const on = letters[5].getWorldPosition(new Vector3()).add(new Vector3(0, 0.6, 0))
  name.tap(new Ray(eye, on.sub(eye).normalize()))
  const furthest = lean().map(() => 0)
  wait(0.4, () => lean().forEach((a, i) => (furthest[i] = Math.max(furthest[i], Math.abs(a)))))
  assert.ok(furthest[5] > 0.1, "it rocks")
  assert.ok(most(furthest.filter((_, i) => i !== 5)) < 0.001, "and only it")
})

test("the letters lie down as the discs are unpacked, and stand up again on the way back", () => {
  const { now, wait, name, lean } = room()
  wait(4)
  now.unbox = 0.2
  wait(0.2)
  const partly = lean()
  assert.ok(most(partly) > 0.5 && partly.some((a) => Math.abs(a) < 0.3), "one after another")
  now.unbox = 0.5
  wait(0.2)
  assert.equal(name.group.visible, false)
  now.unbox = 0
  wait(1.5)
  assert.equal(name.group.visible, true)
  assert.ok(most(lean()) < 0.02)
})

test("the name makes way for an opened project, and is back when it closes", () => {
  const { now, wait, name, lean } = room()
  wait(4)
  now.home = false
  wait(FRAME)
  assert.ok(most(lean()) < 0.2, "it does not vanish at once")
  wait(0.8)
  assert.equal(name.group.visible, false)
  assert.equal(wait(0.2), false, "and asks for no more frames")
  now.home = true
  wait(1.5)
  assert.equal(name.group.visible, true)
  assert.ok(most(lean()) < 0.02)
})

test("the first disc to land in its case sets the light off", () => {
  const { now, wait, letters, light } = room()
  now.cases.push({ discMove: new Flight() }, { discMove: new Flight() })
  now.cases.forEach(({ discMove }, i) => discMove.enter(newPose(), { seconds: 1 + i }))
  const others = () => now.cases.slice(1).forEach((c) => c.discMove.update(newPose(), FRAME))
  wait(0.9, others)
  assert.ok(light.value <= 0, "dark while they are all on their way")
  assert.ok(letters.every((m) => m.scale.z > 0.9), "but already solid")
  wait(0.4, others)
  assert.ok(light.value > 0.5, "lit once one has landed")
})

test("light runs through the whole name once, however the name is first met", () => {
  const { now, wait, letters, light: uRun } = room()
  const end = Math.max(...letters.flatMap((m) => [m, ...(m.children as Mesh[])]).map((m) => {
    const { aTrack } = m.geometry.attributes
    let most = 0
    for (let i = 0; i < aTrack.count; i++) most = Math.max(most, aTrack.getW(i))
    return most
  }))
  now.home = false
  wait(3)
  assert.ok(uRun.value <= 0, "it waits until the name can be seen")
  now.home = true
  wait(1)
  assert.ok(uRun.value > 0.5 && uRun.value < end, `on its way: ${uRun.value.toFixed(2)} of ${end.toFixed(2)}`)
  assert.equal(wait(6), false, "then the room can rest")
  assert.ok(uRun.value > end + 1, "with every groove lit")
})

test("when the lights change, it goes dark first and then light runs through the name again", () => {
  const { now, wait, light } = room()
  wait(8)
  const lit = light.value
  assert.ok(light.dark === 0, "nothing has run in the dark yet")
  now.lights.to("dark", 1)
  wait(0.45)
  assert.ok(light.value === lit && light.dark === 0, "lit on one side of the change, and not yet on the other")
  wait(0.9)
  assert.ok(light.dark > 0.5, "then it runs")
  assert.equal(wait(6), false, "and the room can rest")
  assert.equal(light.dark, lit)
  now.lights.to("light", 1)
  wait(0.45)
  assert.equal(light.value, 0, "the same on the way back")
  wait(7)
  assert.equal(light.value, lit)
})

test("a change of lights that is called off leaves the name as it was", () => {
  const { now, wait, light } = room()
  wait(8)
  const lit = light.value
  now.lights.to("dark", 1)
  wait(0.4)
  now.lights.to("light", 1)
  wait(3, () => assert.equal(light.value, lit))
  assert.equal(light.dark, 0)
})

test("a change of lights made elsewhere on the page waits for the name to come back", () => {
  const { now, wait, light } = room()
  wait(8)
  now.unbox = 1
  now.lights.to("dark", 1)
  wait(4)
  assert.equal(light.dark, 0)
  now.unbox = 0
  wait(1)
  assert.ok(light.dark > 0.5)
})
