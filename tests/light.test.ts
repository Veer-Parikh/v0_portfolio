import assert from "node:assert/strict"
import { test } from "node:test"
import { skills } from "../lib/content.ts"
import { projects } from "../lib/projects.ts"
import { tools } from "../lib/tools.ts"
import { Fan, type LightScore } from "../lib/world/fan.ts"
import { clamp, groupAt, LIGHT, opened, smooth } from "../lib/world/math.ts"

const SCREENS = [
  ["a laptop", 1366, 650, 76],
  ["a desktop", 1920, 1080, 76],
  ["a wide desktop", 2560, 1080, 76],
  ["an old monitor", 1024, 768, 76],
  ["a phone", 390, 844, 64],
  ["a small phone", 360, 640, 64],
  ["a tablet", 820, 1180, 64],
] as const

/** Letters are a little over half as wide as they are tall. */
const long = (name: string, size: number) => name.length * size * 0.57
const ramp = ([a, b]: readonly [number, number], v: number) => clamp((v - a) / (b - a))
const scoreAt = (v: number): LightScore => ({
  dim: ramp(LIGHT.dim, v),
  aside: ramp(LIGHT.aside, v),
  beam: ramp(LIGHT.beam, v),
  split: ramp(LIGHT.split, v),
  near: smooth(LIGHT.near[0], LIGHT.near[1], v),
  focus: opened(v),
  join: ramp(LIGHT.join, v),
  through: ramp(LIGHT.through, v),
})

test("every group of tools opens in turn, after the light has split and before it folds back", () => {
  assert.ok(LIGHT.dim[1] <= LIGHT.beam[0] && LIGHT.beam[1] - 0.05 <= LIGHT.split[1] && LIGHT.split[1] <= LIGHT.near[0])
  skills.forEach((s, i) => {
    for (const off of [-0.12, 0, 0.12]) assert.equal(opened(groupAt(i) + off * LIGHT.step), i, s.group)
    const at = scoreAt(groupAt(i))
    assert.ok(at.near === 1 && at.join === 0 && at.through === 0, s.group)
  })
  assert.ok(Math.abs(LIGHT.hold - LIGHT.through[1]) < 1e-9, "the city begins where the hole has passed")
})

test("a tool only names projects that were built with it", () => {
  assert.equal(tools.length, skills.reduce((n, s) => n + s.items.length, 0))
  for (const t of tools)
    for (const i of t.used) {
      const named = projects[i].tools
      assert.ok(named.includes(t.name) || (t.name === "Vector databases" && named.includes("Pinecone")), `${t.name}: ${projects[i].title}`)
    }
  const mongo = tools.find((t) => t.name === "MongoDB")!
  assert.deepEqual(mongo.used.map((i) => projects[i].slug), ["educonnect", "ims"])
})

for (const [device, w, h, head] of SCREENS)
  test(`on ${device}, every name of an open group is on the page and clear of the others`, () => {
    const fan = new Fan()
    const tall = w / h < 0.85
    fan.fit(w, h, tall, head)
    assert.ok(fan.disc.x - fan.disc.r > -1 && fan.disc.y - fan.disc.r > 0, "the disc is all there")
    skills.forEach((s, g) => {
      fan.update(scoreAt(groupAt(g)), null, 0)
      const names = tools.flatMap((t, i) => (t.group === g ? [{ t, ray: fan.rays[i] }] : []))
      for (const { t, ray } of names) {
        const size = fan.text * ray.size
        assert.ok(ray.show > 0.99, `${t.name} can be read`)
        assert.ok(size >= 17, `${t.name} is ${size.toFixed(1)}px`)
        const end = ray.x + size * 0.6 + long(t.name, size) * Math.cos(ray.turn)
        assert.ok(ray.x > 0 && end < w, `${t.name} ends at ${end.toFixed(0)} of ${w}`)
        const y = ray.y + long(t.name, size) * Math.sin(ray.turn)
        assert.ok(Math.min(ray.y, y) > head && Math.max(ray.y, y) < h, `${t.name} is at ${y.toFixed(0)} of ${h} in ${s.group}`)
      }
      for (let i = 1; i < names.length; i++) {
        const [a, b] = [names[i - 1].ray, names[i].ray]
        const apart = Math.hypot(a.x - b.x, a.y - b.y)
        assert.ok(apart > fan.text * 1.25, `${names[i].t.name} is ${apart.toFixed(0)}px from the one before`)
      }
    })
  })

test("pointing at one tool leaves it bright and the rest dim", () => {
  const fan = new Fan()
  fan.fit(1366, 650, false, 76)
  fan.update(scoreAt(groupAt(2)), 13, 1)
  const [one, other] = [fan.rays[13], fan.rays[14]]
  assert.ok(one.light > other.light * 5 && one.show > 0.9 && other.show < 0.4)
})
