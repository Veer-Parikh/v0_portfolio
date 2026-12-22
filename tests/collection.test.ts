import assert from "node:assert/strict"
import { test } from "node:test"
import { Vector2 } from "three"
import { Collection } from "../lib/world/collection.ts"
import { View } from "../lib/world/kit.ts"
import type { Prints } from "../lib/world/prints.ts"

const FRAME = 1 / 60

/** The real shelf in a laptop-sized window, with nothing printed on it. */
function shelf() {
  const view = new View()
  view.resize(1366, 650, 650, false)
  const discs = new Collection({ of: () => ({ value: null }) } as unknown as Prints)
  discs.fit(view, 0.6, -2.3, 2, -2)
  const score = { unbox: 0, station: 0, exit: 0 }
  const lamp = new Vector2()
  /** Let time pass. Returns whether anything was still moving at the end of it. */
  const wait = (seconds: number) => {
    let moving = false
    for (let i = 0; i < Math.round(seconds / FRAME); i++) moving = discs.update(FRAME, view, score, lamp, false)
    return moving
  }
  /** How far the shelf slides in half a second, in cases' widths or so. */
  const slides = () => {
    const { p } = discs.cases[discs.nearest(3)].move.pose
    const from = p.x
    wait(0.5)
    return Math.abs(p.x - from)
  }
  return { discs, score, wait, slides }
}
/** The same, with a project open and its disc in the reader's hand. */
function holding() {
  const s = shelf()
  s.discs.go({ kind: "project", index: 2 }, s.score)
  s.wait(2.5)
  s.discs.takeOut()
  s.wait(1.5)
  return s
}

test("a thrown shelf slides, and settles by itself", () => {
  const { discs, wait, slides } = shelf()
  discs.fling(8)
  assert.ok(slides() > 1)
  wait(1.2)
  assert.ok(slides() < 0.1)
})

test("a sliding shelf that is caught and held stays where it is let go", () => {
  const { discs, wait, slides } = shelf()
  discs.fling(8)
  wait(0.2)
  discs.dragging = true
  wait(0.5)
  discs.dragging = false
  assert.ok(slides() < 0.1)
})

test("a throw does not carry on after scrolling away and back", () => {
  const { discs, score, wait, slides } = shelf()
  discs.fling(8)
  wait(0.2)
  score.unbox = 0.5
  wait(0.5)
  score.unbox = 0
  wait(FRAME)
  assert.ok(slides() < 0.1)
})

for (const [place, next] of [
  ["the next project", { kind: "project", index: 3 }],
  ["the home page", { kind: "home" }],
] as const)
  test(`a disc in the hand flies back into its case on the way to ${place}`, () => {
    const { discs, score, wait } = holding()
    const { move, discMove } = discs.subject
    const p = discMove.pose.p.clone()
    const q = discMove.pose.q.clone()
    assert.ok(p.distanceTo(move.pose.p) > 1, "it starts outside the case")
    discs.go(next, score)
    wait(FRAME)
    assert.ok(discMove.pose.p.distanceTo(p) < 0.1 && discMove.pose.q.angleTo(q) < 0.1, "it does not jump")
    wait(1.5)
    assert.ok(discMove.pose.p.distanceTo(move.pose.p) < 0.3, "it ends inside the case")
  })

test("a lid waits for the disc on its way back in", () => {
  const { discs, score, wait } = holding()
  const c = discs.subject
  discs.go({ kind: "home" }, score)
  wait(0.4)
  assert.ok(c.open > 0.9, `still open: ${c.open}`)
  wait(2)
  assert.ok(c.open < 0.01, `shut in the end: ${c.open}`)
})

test("a disc in the hand keeps turning while everything else is still", () => {
  const { discs, wait } = holding()
  wait(2)
  const { q } = discs.subject.discMove.pose
  const before = q.clone()
  assert.ok(wait(1), "the room keeps drawing")
  assert.ok(q.angleTo(before) > 0.3)
})

test("a case called back while leaving turns round where it is", () => {
  const { discs, score, wait } = shelf()
  discs.go({ kind: "project", index: 2 }, score)
  wait(2.5)
  const c = discs.subject
  const middle = c.move.pose.p.clone()
  discs.go({ kind: "project", index: 3 }, score)
  wait(0.2)
  const p = c.move.pose.p.clone()
  const { open } = c
  assert.ok(open > 0.3, "its lid is still closing")
  discs.go({ kind: "project", index: 2 }, score)
  wait(FRAME)
  assert.ok(c.move.pose.p.distanceTo(p) < 0.3, "it does not jump")
  assert.ok(Math.abs(c.open - open) < 0.1, "its lid does not snap shut")
  wait(2)
  assert.ok(c.move.pose.p.distanceTo(middle) < 0.05 && c.open > 0.95, "it is back in the middle, open")
})

test("the next project comes in from the side it lies on", () => {
  // From the third of seven: one on, one back, and three back round the end of the row.
  for (const [index, side] of [[3, 1], [1, -1], [6, -1]]) {
    const { discs, score, wait } = shelf()
    discs.go({ kind: "project", index: 2 }, score)
    wait(2.5)
    discs.go({ kind: "project", index }, score)
    wait(0.2)
    assert.equal(Math.sign(discs.subject.move.pose.p.x), side, `project ${index}`)
  }
})
