import assert from "node:assert/strict"
import { test } from "node:test"
import { PerspectiveCamera } from "three"
import { bitsOf, isLit, litOf, OFFICE, places, told, toSave } from "../lib/places.ts"
import { projects } from "../lib/projects.ts"
import { City } from "../lib/world/city/city.ts"
import { areaOf, settle, type Tag } from "../lib/world/city/names.ts"
import { build, CENTRE, EDGE, HOLE, KIND, land, PEAK, PLACES, ROADS, SIGN, TOPS } from "../lib/world/city/plan.ts"
import { DISTANCE, TALL, View } from "../lib/world/kit.ts"

const ALL = (1 << PLACES) - 1

test("there is a place for every project, and one for the office", () => {
  assert.equal(places.length, PLACES)
  assert.deepEqual(places.slice(0, OFFICE).map((p) => p.id), projects.map((p) => p.slug))
  assert.equal(places[OFFICE].project, null)
  for (const p of places) assert.match(p.glow, /^#[0-9a-f]{6}$/, p.name)
})

test("what has been visited is remembered, and nothing else", () => {
  assert.equal(bitsOf(null), 0)
  for (const bits of [0, 1, 5, 130, ALL]) assert.equal(bitsOf(toSave(bits)), bits)
  assert.equal(bitsOf("ims a-project-that-is-gone  office"), (1 << 2) | (1 << OFFICE))
  assert.equal(litOf(5), 2)
  assert.ok(isLit(5, 2) && !isLit(5, 1))
  assert.match(told(0), /^The eight places around MCX are dark/)
  assert.match(told(1), /^One of the eight places around MCX is lit/)
  assert.match(told(7), /^Three of the eight places around MCX are lit/)
  assert.match(told(ALL), /^All eight/)
})

test("the whole city stands on its disc, with the roads left free", () => {
  const m = build()
  const n = m.position.length / 3
  assert.ok([m.position, m.normal, m.wall, m.tint, m.info].every((a) => a.every(Number.isFinite)))
  assert.ok(m.index.every((i) => i >= 0 && i < n))
  assert.ok(n < 14000, `${n} corners`)
  const highest = places.map(() => 0)
  for (let i = 0; i < n; i++) {
    const [x, y, z] = m.position.slice(i * 3, i * 3 + 3)
    const [kind, place, , top] = m.info.slice(i * 4, i * 4 + 4)
    const r = Math.hypot(x, z)
    assert.ok(Object.values(KIND).includes(kind as 0))
    if (place === CENTRE) {
      // In the hole of the disc, clear of its edge.
      assert.ok(y >= 0 && y <= PEAK && r < HOLE - 0.05, `a corner of MCX at ${r.toFixed(2)}, ${y.toFixed(2)}`)
      continue
    }
    assert.ok(y >= 0 && r < EDGE && r > HOLE, `a corner of ${places[place].name} at ${r.toFixed(2)}, ${y.toFixed(2)}`)
    if (y < 0.05) for (const road of ROADS) assert.ok(Math.abs(r - road) > 0.17, `something of ${places[place].name} stands on the road at ${road}`)
    if (top === TOPS[place]) highest[place] = Math.max(highest[place], y)
  }
  highest.forEach((y, i) => assert.ok(y <= TOPS[i] + 0.1 && y > TOPS[i] - 0.35, `${places[i].name} is ${y.toFixed(2)} high, and its name at ${TOPS[i]}`))
})

test("the logo of MCX is on all four sides, at the top and over the lobby", () => {
  const m = build()
  for (const kind of [KIND.sign, KIND.fascia]) {
    const ways = new Set<string>()
    for (let i = 0; i < m.position.length / 3; i++) {
      if (m.info[i * 4] !== kind) continue
      ways.add([m.normal[i * 3], m.normal[i * 3 + 2]].map((v) => v.toFixed(2)).join())
      if (kind === KIND.sign) assert.ok(Math.abs(m.position[i * 3 + 1] - SIGN) < 0.35)
    }
    assert.equal(ways.size, 4)
  }
  // It is drawn on its own, after everything else.
  assert.ok(m.last > 0 && m.index.slice(m.last).every((i) => m.info[i * 4 + 1] === CENTRE))
  assert.ok(m.index.slice(0, m.last).every((i) => m.info[i * 4 + 1] !== CENTRE))
})

test("the river runs through the valley and out at both ends", () => {
  for (let z = -1.5; z <= 1.5; z += 0.1) {
    const lowest = Math.min(...Array.from({ length: 60 }, (_, i) => land(-1.7 + i * 0.058, z)))
    assert.ok(lowest < 0.02, `a dam at ${z.toFixed(1)}`)
  }
  assert.ok(Math.max(...Array.from({ length: 60 }, (_, i) => land(-1.7 + i * 0.058, 0))) > 0.7, "with hills beside it")
})

test("no two names cover each other, or the words", () => {
  const tag = (x: number, y: number, front: number): Tag => ({ x, y, w: 100, h: 24, front })
  const words = [{ left: 0, top: 0, right: 300, bottom: 200 }]
  const tags = [tag(400, 300, -1), tag(430, 306, 1), tag(280, 190, 0.5), tag(700, 300, 0)]
  assert.deepEqual(settle(tags, words), [false, true, false, true], "the one in front stays")
  assert.deepEqual(settle(tags, words, 0), [true, false, false, true], "unless another one is pointed at")
  assert.deepEqual(areaOf(tags[0]), { left: 350, top: 276, right: 450, bottom: 300 })
})

const look = (w: number, h: number) => {
  const view = new View()
  view.resize(w, h, h, w / h < 0.85)
  const camera = new PerspectiveCamera((2 * Math.atan(TALL / 2 / DISTANCE) * 180) / Math.PI, w / h, 0.1, 90)
  camera.position.z = DISTANCE
  camera.updateMatrixWorld()
  return { view, camera }
}
for (const [device, w, h] of [["a laptop", 1366, 650], ["a wide desktop", 2560, 1080], ["a phone", 390, 844]] as const)
  test(`on ${device}, the city fits the hole it is seen through, and then the window`, () => {
    const { view, camera } = look(w, h)
    const city = new City()
    city.fit(view)
    const score = { on: true, lit: 0, place: null }
    for (let i = 0; i < 120; i++) city.update(1 / 60, view, camera, { ...score, through: 0.3, hole: { x: w / 2, y: h / 2, r: 60 }, tip: 0 })
    const edge = (city.group.scale.x * EDGE * view.unit * DISTANCE) / (DISTANCE - city.group.position.z)
    assert.ok(edge < 60, `${edge.toFixed(0)}px of city through a hole of 60`)
    // Once round, by hand.
    for (let i = 0; i < 120; i++) {
      city.drag(w * 0.03, 0.016)
      city.update(1 / 60, view, camera, { ...score, through: 1, hole: { x: 0, y: 0, r: 0 }, tip: 1 })
      for (const [k, m] of city.marks.entries()) assert.ok(m.y > h * 0.14 && m.y < h * 0.95 && (m.x > 0 && m.x < w || m.front < 0.5), `${places[k]?.name ?? "MCX"} at ${m.x.toFixed(0)}, ${m.y.toFixed(0)}`)
      const { left, top, right, bottom } = city.sign
      assert.ok(left > 0 && right < w && top > h * 0.14 && bottom < h * 0.9, "the logo is in the window")
    }
  })

test("a place can be turned to the front and picked there", () => {
  const { view, camera } = look(1366, 650)
  const city = new City()
  city.fit(view)
  for (const i of [5, 2, 7]) {
    city.face(i)
    for (let k = 0; k < 240; k++) city.update(1 / 60, view, camera, { on: true, lit: 0, place: i, through: 1, hole: { x: 0, y: 0, r: 0 }, tip: 1 })
    const m = city.marks[i]
    assert.ok(m.front > 0.999, `${places[i].name} is at ${m.front}`)
    assert.equal(city.pick(m.x, m.y + 40, view, camera), i)
  }
  city.face(CENTRE)
  for (let k = 0; k < 240; k++) city.update(1 / 60, view, camera, { on: true, lit: 0, place: CENTRE, through: 1, hole: { x: 0, y: 0, r: 0 }, tip: 1 })
  assert.equal(city.pick(city.marks[CENTRE].x, city.marks[CENTRE].y + 30, view, camera), CENTRE, "MCX, in the middle")
  assert.equal(city.pick(60, 200, view, camera), null)
})
