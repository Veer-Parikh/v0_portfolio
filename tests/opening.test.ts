import assert from "node:assert/strict"
import { test } from "node:test"
import { runInNewContext } from "node:vm"
import { PerspectiveCamera, Vector2 } from "three"
import { highlights, parts, skills } from "../lib/content.ts"
import { chooseOpening, OPENINGS, type Opening } from "../lib/opening.ts"
import { projects } from "../lib/projects.ts"
import { Collection } from "../lib/world/collection.ts"
import { bend, CHANGES, DIVE, FACTS, LONG, PIECES, PLAYER, ride, RISE, SAID, stacks, TEAMS } from "../lib/world/cues.ts"
import { DISTANCE, View } from "../lib/world/kit.ts"
import { BACK, Nameplate } from "../lib/world/nameplate.ts"
import type { Moment } from "../lib/world/opening.ts"
import { onLetters } from "../lib/world/pieces.ts"
import { Player } from "../lib/world/player.ts"
import type { Prints } from "../lib/world/prints.ts"
import { Tunnel } from "../lib/world/tunnel.ts"

const FRAME = 1 / 60
const prints = { of: () => ({ value: null }) } as unknown as Prints
const steps = Array.from({ length: 1001 }, (_, i) => i / 1000)

/** Loads of the page in one browser. */
function browser(storage: "kept" | "blocked" = "kept") {
  const kept = new Map<string, string>()
  const blocked = () => {
    throw new Error("This browser keeps nothing")
  }
  const localStorage = storage === "blocked" ? { getItem: blocked, setItem: blocked } : { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) }
  return (search = "") => {
    const root = { dataset: {} as { opening?: Opening } }
    runInNewContext(chooseOpening, { document: { documentElement: root }, localStorage, location: { search }, URLSearchParams })
    return root.dataset.opening
  }
}

test("every load of the site gets one of the openings, never the same twice running", () => {
  const load = browser()
  const seen = new Map<string | undefined, number>()
  let last: string | undefined
  for (let i = 0; i < 600; i++) {
    const now = load()
    assert.notEqual(now, last)
    seen.set(now, (seen.get(now) ?? 0) + 1)
    last = now
  }
  assert.deepEqual([...seen.keys()].sort(), [...OPENINGS].sort())
  for (const [name, times] of seen) assert.ok(times > 130, `${name} came up ${times} times in 600`)
})

test("the first visit can get any of them, and so can one where nothing is kept", () => {
  const first = new Set(Array.from({ length: 200 }, () => browser()()))
  const blocked = browser("blocked")
  const kept = new Set(Array.from({ length: 200 }, () => blocked()))
  assert.equal(first.size, OPENINGS.length)
  assert.equal(kept.size, OPENINGS.length)
})

test("a particular opening can be asked for in the address", () => {
  const load = browser()
  for (const o of OPENINGS) for (let i = 0; i < 3; i++) assert.equal(load(`?opening=${o}`), o)
  assert.ok(OPENINGS.includes(load("?opening=nonsense")!))
})

test("the way through the tunnel only goes forwards, and slowest past the facts", () => {
  let last = Infinity
  for (const p of steps.filter((p) => p >= DIVE)) {
    const { place, speed } = ride(p)
    assert.ok(place <= last + 1e-9 && speed <= 1e-6, `at ${p}`)
    last = place
  }
  assert.ok(last < -LONG, "comes out of the far end")
  const near = (z: number) => steps.filter((p) => p >= DIVE && ride(p).place - z < 14 && ride(p).place - z > 5.6).length / steps.length
  // Half a screen of scrolling is about four turns of a wheel.
  for (const z of FACTS) assert.ok(near(z) * 5 > 0.45, `${(near(z) * 5).toFixed(2)} screens to read the fact at ${z}`)
  assert.equal(FACTS.length, Object.keys(highlights).length)
})

test("the tunnel is straight where it is entered and left, and winds without corners", () => {
  for (const z of [0, 1, -LONG, -LONG - 2]) assert.ok(Math.hypot(bend(z).x, bend(z).y) < 1e-9)
  for (let z = 0; z > -LONG; z -= 0.5) assert.ok(Math.hypot(bend(z).x - bend(z - 0.5).x, bend(z).y - bend(z - 0.5).y) < 0.55, `at ${z}`)
})

test("there are 5,000 pieces, and Veer's team has the second tallest of 40 stacks", () => {
  const { counts, mine } = stacks()
  assert.equal(PIECES, 5000)
  assert.equal(counts.length, TEAMS)
  assert.equal(counts.reduce((a, b) => a + b), PIECES)
  assert.equal([...counts].sort((a, b) => b - a).indexOf(counts[mine]), 1)
  assert.equal(new Set([...counts].sort((a, b) => b - a).slice(0, 3)).size, 3, "with nobody level")
})

test("the pieces start out all over the letters", () => {
  const places = onLetters(PIECES)
  assert.equal(places.length, PIECES)
  for (const word of [0, 1]) {
    const xs = places.filter((p) => p.word === word)
    assert.ok(xs.length > PIECES * 0.3)
    for (const { x, y } of xs) assert.ok(x > -0.1 && y > -0.1 && y < 1.4 && Number.isFinite(x + y))
  }
})

test("each change is over before the next one starts, and the words come in between", () => {
  const { crumble, stacks: stack, wheel, away } = CHANGES
  const order = [crumble, stack, wheel, away].flat()
  assert.deepEqual([...order].sort((a, b) => a - b), order)
  const long = ([from, to]: readonly [number, number]) => (to - from) * 5
  for (const said of Object.values(SAID).flat()) assert.ok(long(said) > 0.6, `${long(said).toFixed(2)} screens`)
  const last = PLAYER.first + (parts.length - 1) * PLAYER.every + PLAYER.takes
  assert.ok((PLAYER.close[0] - 0.05 - last) * 5 > 0.3, "all of the parts can be read together for a while")
  assert.ok(PLAYER.leave[0] < RISE)
})

test("the player has a part for every group of skills", () => {
  assert.deepEqual(parts.map((p) => p.group).sort(), skills.map((s) => s.group).sort())
  assert.ok(SAID.player.length === 1)
  assert.equal(projects.length, 7, "the page says seven")
})

/** Everything an opening is told in a frame. */
function moment(size: [number, number]) {
  const view = new View()
  view.resize(size[0], size[1], size[1], size[0] < size[1])
  const camera = new PerspectiveCamera((Math.atan(2.7 / DISTANCE) * 360) / Math.PI, size[0] / size[1], 0.1, 90)
  camera.position.z = DISTANCE
  camera.updateMatrixWorld()
  const m: Moment = { dt: FRAME, time: 3, p: 0, view, camera, lamp: new Vector2(0.4, 0.2), hand: true, title: [{ x: -4, y: 0, size: 1.4 }, { x: 0.3, y: 0, size: 1.4 }], hole: { x: 2.4, y: 1.5, r: 0.05 } }
  return m
}

test("the parts' names stay beside them and inside the window", () => {
  for (const size of [[1366, 650], [1920, 1080], [1024, 700], [1280, 1000], [2560, 1300]] as [number, number][]) {
    const player = new Player(prints)
    const m = moment(size)
    m.p = 0.5
    player.update(m)
    assert.ok(player.labels.every((l) => l.show === 1), "all there at once")
    const wide = Math.min(size[0] * 0.24, 420)
    player.labels.forEach(({ x, y }, i) => {
      assert.ok(x > 0 && x + wide < size[0], `part ${i} at ${size}: ${x}`)
      assert.ok(y > 60 && y < size[1] - 50, `part ${i} at ${size}: ${y}`)
      assert.ok(i % 2 ? x + wide < size[0] / 2 : x > size[0] / 2, "on its own side")
    })
  }
})

test("on a narrow screen the parts are named one at a time", () => {
  const player = new Player(prints)
  const m = moment([390, 844])
  const named = new Set<number>()
  for (const p of steps) {
    player.update(Object.assign(m, { p }))
    const clear = player.labels.flatMap((l, i) => (l.show > 0.5 ? [i] : []))
    assert.ok(clear.length <= 1, `${clear} at ${p}`)
    clear.forEach((i) => named.add(i))
  }
  assert.equal(named.size, parts.length)
})

test("going into the tunnel there is no jump", () => {
  const tunnel = new Tunnel(prints)
  const m = moment([1366, 650])
  const eye = (p: number) => {
    tunnel.update(Object.assign(m, { p }))
    const { position, quaternion } = (tunnel as unknown as { within: PerspectiveCamera }).within
    return { position: position.clone(), quaternion: quaternion.clone() }
  }
  const [before, after] = [eye(DIVE - 1e-6), eye(DIVE + 1e-6)]
  assert.ok(before.position.distanceTo(after.position) < 1e-2, `${before.position.toArray()} then ${after.position.toArray()}`)
  assert.ok(before.quaternion.angleTo(after.quaternion) < 1e-2)
})

/** The shelf while an opening plays. */
function offstage() {
  const view = new View()
  view.resize(1366, 650, 650, false)
  const discs = new Collection(prints)
  discs.fit(view, 0.6, -2.3, 2, -2)
  discs.waiting = true
  const wait = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / FRAME); i++) discs.update(FRAME, view, { unbox: 0, station: 0, exit: 0 }, new Vector2(), false)
  }
  const seen = () => discs.cases.filter((c) => c.root.visible || c.disc.visible).length
  return { discs, wait, seen }
}

test("the shelf stays out of an opening, comes in when it ends, and leaves when the reader goes back", () => {
  const { discs, wait, seen } = offstage()
  wait(1)
  assert.equal(seen(), 0)
  discs.arrive()
  wait(5)
  assert.ok(seen() >= 7, `${seen()} there`)
  discs.depart()
  wait(4)
  assert.equal(seen(), 0)
  discs.settle()
  wait(0.1)
  assert.ok(seen() >= 7)
})

test("in an opening the name stands in the middle, and crumbles from the left", () => {
  const view = new View()
  view.resize(1366, 650, 650, false)
  const name = new Nameplate()
  const at = (bottom: number) => [
    { left: 64, bottom, height: 180 },
    { left: 640, bottom, height: 180 },
  ]
  name.fit(view, at(329), at(390))
  const [shelf, title] = [329, 390].map((y) => ((650 / 2 - y) / view.unit) * ((DISTANCE - BACK) / DISTANCE))
  const lights = { under: "light", over: "light", spread: 1 } as never
  const play = (part?: Moment | object) => name.update(FRAME, view, { unbox: 0, home: true, pointer: null, cases: [], lights, part: part as never })
  const up = () => name.group.children[0].position.y
  play({ title: true, fall: 0, crumbled: -1e3, dark: false, calm: false })
  assert.ok(Math.abs(up() - title) < 0.05, `${up()} for ${title}`)
  assert.ok(name.group.visible)
  play({ title: true, fall: 0, crumbled: view.half * 1.6, dark: false, calm: false })
  assert.ok(!name.group.visible, "nothing is left of it")
  play()
  assert.ok(Math.abs(up() - shelf) < 0.05, `${up()} for ${shelf}`)
  assert.ok(name.group.visible)
})
