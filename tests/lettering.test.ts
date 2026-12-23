import assert from "node:assert/strict"
import { test } from "node:test"
import { Vector3 } from "three"
import { drawing, words, type Letter } from "../lib/lettering.ts"
import { solid } from "../lib/world/nameplate.ts"

type Point = [number, number]
const all = words.flatMap((w) => w.letters)

/** Follow a drawing the way a browser would, as closed shapes of short lines, in letter heights from the floor up. */
function follow(d: string) {
  const shapes: Point[][] = []
  let [x, y] = [0, 0]
  for (const [, op, args] of d.matchAll(/([MLAZ])([^MLAZ]*)/g)) {
    const n = (args.match(/-?[\d.]+/g) ?? []).map(Number)
    if (op === "M") shapes.push([])
    if (op === "A") {
      const [radius, , , , sweep, ex, ey] = n
      const half = Math.hypot(ex - x, ey - y) / 2
      const r = Math.max(radius, half)
      const side = sweep ? 1 : -1
      const off = (Math.sqrt(r * r - half * half) * side) / (2 * half)
      const [cx, cy] = [(x + ex) / 2 - (ey - y) * off, (y + ey) / 2 + (ex - x) * off]
      const from = Math.atan2(y - cy, x - cx)
      const turn = 2 * Math.asin(half / r) * side
      for (let i = 1; i <= 24; i++) shapes.at(-1)!.push([cx + r * Math.cos(from + (turn * i) / 24), cy + r * Math.sin(from + (turn * i) / 24)])
    } else if (n.length) shapes.at(-1)!.push([n[0], n[1]])
    if (n.length) [x, y] = n.slice(-2)
  }
  return shapes.map((s) => s.map(([a, b]): Point => [a / 100, 1 - b / 100]))
}
/** Whether a point is inked, by the rule browsers fill shapes with. */
function inked(shapes: Point[][], x: number, y: number) {
  let winding = 0
  for (const s of shapes)
    s.forEach(([ax, ay], i) => {
      const [bx, by] = s[(i + 1) % s.length]
      if (ay <= y === by <= y) return
      if (ax + ((y - ay) / (by - ay)) * (bx - ax) > x) winding += by > ay ? 1 : -1
    })
  return winding !== 0
}
const extent = (l: Letter) => {
  const points = follow(drawing([l]).body).flat()
  const [xs, ys] = [points.map((p) => p[0]), points.map((p) => p[1])]
  return { left: Math.min(...xs), right: Math.max(...xs), foot: Math.min(...ys), top: Math.max(...ys) }
}
const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 0.004, `${what}: ${a.toFixed(3)}, not ${b}`)

/** Corners of every triangle, and which way each corner says it faces. */
function* faces(l: Letter) {
  const g = solid(l)
  const { position, normal } = g.attributes
  const index = g.index!
  const at = (a: typeof position, i: number) => new Vector3().fromBufferAttribute(a as never, index.getX(i))
  for (let i = 0; i < index.count; i += 3)
    yield { corners: [0, 1, 2].map((k) => at(position, i + k)), looks: [0, 1, 2].map((k) => at(normal, i + k)) }
}

test("the drawn letters spell the name", () => {
  assert.equal(words.map((w) => w.letters.map((l) => l.char).join("")).join(" "), "Veer Parikh")
})

test("every letter stands on the line, and tall ones are all as tall", () => {
  for (const l of all) {
    const { foot, top } = extent(l)
    near(foot, 0, `foot of ${l.char}`)
    near(top, "VPikh".includes(l.char) ? 1 : 0.86, `top of ${l.char}`)
  }
})

test("letters sit close together without touching", () => {
  for (const w of words) {
    w.letters.forEach((l, i) => {
      const { left, right } = extent(l)
      near(left, l.x, `left of ${l.char}`)
      near(right, l.x + l.wide, `right of ${l.char}`)
      const next = w.letters[i + 1]
      if (next) assert.ok(next.x - right > 0.03 && next.x - right < 0.12, `${l.char}${next.char}: ${(next.x - right).toFixed(3)}`)
      else near(w.wide, right, "width of the word")
    })
  }
})

test("a letter standing in the room has the outline it has on the page", () => {
  for (const l of all) {
    const shapes = follow(drawing([l]).body)
    const front = [...faces(l)].filter((f) => f.looks.every((n) => n.z > 0.5)).map((f) => f.corners)
    const covered = (x: number, y: number) =>
      front.some(([a, b, c]) => {
        const side = (p: Vector3, q: Vector3) => (q.x - p.x) * (y - p.y) - (q.y - p.y) * (x - p.x)
        const [u, v, w] = [side(a, b), side(b, c), side(c, a)]
        return (u >= 0 && v >= 0 && w >= 0) || (u <= 0 && v <= 0 && w <= 0)
      })
    let [ink, paper] = [0, 0]
    for (let x = -0.03; x < l.wide + 0.03; x += 0.021)
      for (let y = -0.03; y < 1.03; y += 0.021) {
        const flat = inked(shapes, l.x + x, y)
        // Too close to an edge to call.
        if ([[-1, 0], [1, 0], [0, -1], [0, 1]].some(([i, j]) => inked(shapes, l.x + x + i * 0.008, y + j * 0.008) !== flat)) continue
        assert.equal(covered(x, y), flat, `${l.char} at ${x.toFixed(2)}, ${y.toFixed(2)}`)
        if (flat) ink++
        else paper++
      }
    assert.ok(ink > 100 && paper > 100, `${l.char}: ${ink} inked, ${paper} not`)
  }
})

test("every face of a standing letter looks outwards", () => {
  for (const l of all)
    for (const { corners: [a, b, c], looks } of faces(l)) {
      const n = b.clone().sub(a).cross(c.clone().sub(a))
      if (n.length() < 1e-9) continue
      n.normalize()
      for (const look of looks) assert.ok(n.dot(look) > 0.9, `${l.char}: a face is inside out near ${a.toArray().map((v) => v.toFixed(2))}`)
    }
})

test("the grooves stay inside their letter", () => {
  for (const l of all) {
    const shapes = follow(drawing([l]).body)
    const lines = follow(drawing([l]).grooves)
    assert.ok(lines.length >= 5, `${l.char} has ${lines.length}`)
    for (const [x, y] of lines.flat()) assert.ok(inked(shapes, x, y), `${l.char} at ${x.toFixed(2)}, ${y.toFixed(2)}`)
  }
})
