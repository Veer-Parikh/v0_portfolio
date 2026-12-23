import assert from "node:assert/strict"
import { test } from "node:test"
import { dwell, easeInOut, timeline, wheel, wrap } from "../lib/world/math.ts"
import { Pace } from "../lib/world/pace.ts"
import { Rope } from "../lib/world/rope.ts"
import { reachedAt, Sweep } from "../lib/world/sweep.ts"

test("discs come to rest exactly on each station and never roll backwards", () => {
  for (let i = 0; i <= 6; i++) assert.equal(dwell(i), i)
  let last = -1
  for (let p = 0; p <= 6; p += 0.01) {
    const v = dwell(p)
    assert.ok(v >= last, `went backwards at ${p}`)
    last = v
  }
  assert.equal(dwell(2.1), 2, "holds still just after arriving")
  assert.equal(dwell(2.9), 3, "holds still just before leaving")
})

test("the work timeline runs unbox, tour, exit without gaps", () => {
  const vh = 650
  const line = timeline(7)
  assert.deepEqual(line.at(0, vh), { unbox: 0, station: 0, exit: 0 })
  const end = line.at(line.length * vh, vh)
  assert.ok(end.unbox === 1 && end.station === 6 && end.exit > 1 - 1e-9)
  for (let i = 0; i < 7; i++) {
    const s = line.at(line.stationAt(i) * vh, vh)
    assert.ok(Math.abs(s.station - i) < 1e-9 && s.unbox > 1 - 1e-9 && s.exit < 1e-9, `station ${i}`)
  }
})

test("wrap keeps an endless shelf centred on zero", () => {
  assert.equal(wrap(11, 21), -10)
  assert.equal(wrap(-11, 21), 10)
  assert.equal(wrap(3, 21), 3)
})

test("a pass hangs at the end of its strap and survives being thrown", () => {
  const rope = new Rope({ length: 2, width: 1.5, height: 2 })
  rope.anchor(0, 5, 0)
  rope.reset()
  for (let i = 0; i < 60 * 8; i++) rope.step(1 / 60)
  const top = rope.top()
  assert.ok(Math.abs(5 - 2 - top[1]) < 0.06, `clip rests at ${top[1]}`)
  assert.ok(Math.abs(top[0]) < 0.05)

  for (let i = 0; i < 30; i++) {
    rope.pull(40 * Math.sin(i * 2.1), 30 * Math.cos(i * 1.7), 12, 0.4, 0.4)
    rope.step(1 / 60)
  }
  rope.release()
  for (let i = 0; i < 60 * 12; i++) rope.step(i === 40 ? 0.5 : 1 / 60)
  const after = rope.top()
  assert.ok(after.every(Number.isFinite), "stays finite")
  assert.ok(Math.abs(5 - 2 - after[1]) < 0.12 && Math.abs(after[0]) < 0.25, `settles again at ${after}`)
})

test("turning the rack swings the passes without flinging them over the page", () => {
  const spread = [1.44, 1.95]
  const width = 1.78
  const rack = { at: 0, speed: 0 }
  const ropes = Array.from({ length: 6 }, () => new Rope({ length: 2.8, width, height: 2.6 }))
  const angle = (i: number) => ((i - rack.at) / 6) * Math.PI * 2
  const rail = (i: number) => [Math.sin(angle(i)) * spread[0], 0, (Math.cos(angle(i)) - 1) * spread[1]] as const
  const hang = () => ropes.forEach((r, i) => r.anchor(...rail(i)))
  hang()
  ropes.forEach((r) => r.reset())

  let reach = 0
  let swing = 0
  let late = 0
  for (let f = 0; f < 60 * 5; f++) {
    wheel(rack, 3, 6, 1 / 60)
    hang()
    ropes.forEach((r, i) => {
      r.step(1 / 60)
      const { origin, y } = r.frame({ origin: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] })
      const from = rail(i)
      const middle = [0, 1, 2].map((k) => origin[k] - y[k] * 1.35)
      const tilt = (Math.atan2(Math.hypot(middle[0] - from[0], middle[2] - from[2]), from[1] - middle[1]) * 180) / Math.PI
      reach = Math.max(reach, Math.abs(middle[0]) + width / 2)
      swing = Math.max(swing, tilt)
      if (f > 60 * 2.2) late = Math.max(late, tilt)
    })
  }
  assert.ok(Math.abs(wrap(rack.at - 3, 6)) < 0.01, "the chosen pass is at the front")
  assert.ok(swing > 10, `swings enough to feel real: ${swing.toFixed(1)}`)
  assert.ok(reach < spread[0] + width / 2 + 0.08, `stays beside the list: ${reach.toFixed(2)}`)
  assert.ok(late < 3, `hangs still again soon after: ${late.toFixed(1)}`)
})

test("a pass thrown by hand swings freely before it calms down", () => {
  const swung = (loose: number) => {
    const rope = new Rope({ length: 2.8, width: 1.78, height: 2.6 })
    rope.anchor(0, 0, 0)
    rope.reset()
    rope.loose = loose
    rope.push(9, 0, 0)
    let far = 0
    for (let i = 0; i < 90; i++) {
      rope.step(1 / 60)
      far = Math.max(far, Math.abs(rope.top()[0]))
    }
    return far
  }
  assert.ok(swung(1) > swung(0) * 1.5, `${swung(1).toFixed(2)} against ${swung(0).toFixed(2)}`)
})

test("a colour changed again before it has crossed the screen never jumps", () => {
  // Eleven points across a screen. A sweep starts a tenth of a screen beyond one side.
  const points = Array.from({ length: 11 }, (_, i) => i / 10)
  const look = (s: Sweep<string>) => points.map((x) => (Math.abs(x - (s.side > 0 ? 1.1 : -0.1)) < s.spread * 1.15 ? s.over : s.under))
  for (const next of ["green", "red"]) {
    for (let frames = 0; frames < 60; frames += 4) {
      const s = new Sweep("red")
      s.to("blue", 1)
      for (let i = 0; i < frames; i++) s.update(1 / 60)
      let seen = look(s)
      s.to(next, next === "red" ? -1 : 1)
      for (let i = 0; i < 120; i++) {
        s.update(1 / 60)
        const now = look(s)
        const changed = now.filter((c, k) => c !== seen[k]).length
        assert.ok(changed <= 2, `${changed} of 11 points went from ${seen[0]} to ${now[0]} at once, ${frames} frames in`)
        seen = now
      }
      assert.ok(seen.every((c) => c === next), `ends ${next}: ${seen}`)
    }
  }
})

test("a change of lights that is called off goes back the way it came, and can be made again at once", () => {
  const lights = new Sweep("light", 0)
  const wait = (frames: number, each?: () => void) => {
    let moving = false
    for (let i = 0; i < frames; i++) {
      moving = lights.update(1 / 60)
      each?.()
    }
    return moving
  }
  lights.to("dark", 1)
  wait(24)
  const far = lights.spread
  assert.ok(lights.over === "dark" && far > 0.1 && far < 0.9, `part of the way: ${far.toFixed(2)}`)
  lights.to("light", 1)
  let last = far
  wait(22, () => {
    assert.ok(lights.over === "dark" && lights.spread < last, "the dark draws back")
    last = lights.spread
  })
  assert.equal(wait(5), false, "then everything rests")
  assert.deepEqual([lights.under, lights.over], ["light", "light"])
  lights.to("dark", 1)
  wait(1)
  assert.equal(lights.over, "dark", "and the next one sets off straight away")
  wait(70)
  assert.ok(lights.over === "dark" && lights.spread === 1)
})

test("words are told exactly when a change of lights will reach them", () => {
  for (let share = 0; share <= 1; share += 0.05) assert.ok(Math.abs(easeInOut(reachedAt(share)) - share) < 1e-9, `${share}`)
})

test("zooming in, or a sharper screen, is drawn sharper", () => {
  const pace = new Pace()
  assert.equal(pace.density(1), 1)
  assert.equal(pace.density(1.5), 1.5)
  assert.equal(pace.density(3), 1.75, "up to a point")
  assert.equal(pace.density(0.5), 0.5)
})

test("a computer that falls behind draws less, and still does after zooming", () => {
  const pace = new Pace()
  const second = (ms: number) => Array.from({ length: 50 }, () => pace.frame(ms, 1)).at(-1)
  assert.equal(second(16.7), false)
  assert.equal(pace.density(1), 1)
  assert.equal(second(33), true)
  assert.equal(pace.density(1), 0.82)
  assert.ok(Math.abs(pace.density(1.5) - 1.23) < 1e-9)
  for (let i = 0; i < 5; i++) second(33)
  assert.equal(pace.density(1), 0.7, "but never too coarse to look at")
})
