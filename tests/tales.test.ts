import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import { test } from "node:test"
import { InstancedBufferAttribute, Mesh, ShaderMaterial, Vector2 } from "three"
import { projects } from "../lib/projects.ts"
import { tales } from "../lib/tales.ts"
import { partAt, STORY, telling } from "../lib/world/math.ts"
import { Aim, part, type Tale, type Telling } from "../lib/world/tales/set.ts"

/** Enough of a page to paint a sign on. */
const brush = new Proxy({}, { get: (_, k) => (k === "measureText" ? () => ({ width: 100 }) : () => {}), set: () => true })
Object.assign(globalThis, {
  document: { body: {}, createElement: () => ({ getContext: () => brush }) },
  getComputedStyle: () => ({ fontFamily: "sans-serif" }),
})

const WORLDS: Record<string, () => Promise<Telling>> = {
  educonnect: () => import("../lib/world/tales/educonnect.ts"),
  floodsight: () => import("../lib/world/tales/floodsight.ts"),
  ims: () => import("../lib/world/tales/ims.ts"),
  nexgate: () => import("../lib/world/tales/nexgate.ts"),
  educare: () => import("../lib/world/tales/educare.ts"),
  mindlink: () => import("../lib/world/tales/mindlink.ts"),
  "websec-advisor": () => import("../lib/world/tales/websec.ts"),
}

test("every project is told in three parts, with a picture of each for the plain page", () => {
  assert.equal(tales.length, projects.length)
  tales.forEach(({ parts }, i) => {
    const { slug } = projects[i]
    assert.equal(parts.length, 3, slug)
    assert.equal(new Set(parts.map((p) => p.title)).size, 3, slug)
    for (const { title, text } of parts) assert.ok(title.length > 5 && title.length < 40 && text.length > 20, `${slug}: ${title}`)
    for (let k = 0; k <= 3; k++) for (const dir of ["", "dark/"]) assert.ok(existsSync(`public/stills/${dir}${slug}-${k}.webp`), `${dir}${slug}-${k}`)
  })
})

test("a story runs through its parts, rests, and then packs itself away", () => {
  let last = telling(0)
  assert.deepEqual(last, { b: 0, pack: 0 })
  for (let v = 0; v <= STORY.length; v += 0.01) {
    const now = telling(v)
    assert.ok(now.b >= last.b && now.pack >= last.pack)
    assert.ok(now.pack === 0 || now.b === 3, "nothing is packed before the last part has ended")
    last = now
  }
  assert.deepEqual(last, { b: 3, pack: 1 })
  for (const i of [0, 1, 2]) assert.equal(part(i, telling(partAt(i)).b), 1, "a link to a part leads to where all of it can be seen")
})

for (const [slug, load] of Object.entries(WORLDS)) {
  test(`the world of ${slug} can be played through and back without anything getting lost`, async () => {
    const { default: World, before } = await load()
    await before?.()
    const tale: Tale = new World()
    assert.equal(tale.shots.length, 4)
    const aim = new Aim()
    const meshes: Mesh[] = []
    tale.set.scene.traverse((o) => void (o instanceof Mesh && meshes.push(o)))
    const look = (b: number, time: number, tall: boolean) => {
      const beat = { dt: 1 / 60, time, b, tall, lamp: new Vector2(0.2, -0.3), hand: true }
      const k = Math.min(2, Math.floor(b))
      aim.between(tale.shots[k], tale.shots[k + 1], b - k)
      tale.update(beat)
      tale.shot?.(beat, aim)
      tale.set.scene.updateMatrixWorld()
      const said = `${slug} at ${b.toFixed(2)}`
      for (const v of [aim.x, aim.y, aim.z, aim.yaw, aim.tip]) assert.ok(Number.isFinite(v), `${said}: camera`)
      assert.ok(aim.wide > 0.5 && aim.high > 0.5, `${said}: camera`)
      for (const m of meshes) {
        assert.ok(m.matrixWorld.elements.every(Number.isFinite), `${said}: something is nowhere`)
        for (const a of Object.values(m.geometry.attributes)) if (a instanceof InstancedBufferAttribute) assert.ok((a.array as Float32Array).every(Number.isFinite), `${said}: one of many is nowhere`)
        for (const u of Object.values((m.material as ShaderMaterial).uniforms)) if (typeof u.value === "number") assert.ok(Number.isFinite(u.value), `${said}: a setting is not a number`)
      }
    }
    const step = 1 / 24
    for (const tall of [false, true]) {
      for (let b = 0; b <= 3; b += step) look(Math.min(3, b), b * 3, tall)
      // Then straight back, and a jump, as a link or a dragged scrollbar would make.
      for (let b = 3; b >= 0; b -= step * 3) look(Math.max(0, b), 9 + b, tall)
      for (const b of [3, 0, 1.5, 0.5, 2.99]) look(b, 20, tall)
    }
    tale.set.dispose()
  })
}
