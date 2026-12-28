import * as THREE from "three"
import { chance } from "../math"
import { ease, Many, pop, rgb, span, strand, type Spot } from "../tales/set"
import { boxes, Folk, WEAR, type Floor, type House } from "./house"

/*
 * MCX. A trading hall: gold, oil and copper stand on the floor and feed a small network, and prices
 * run over the wall. The prices are made up as they go.
 */

const BARS = 24
const WALL = { x: -0.72, y: 1.78, w: 3.3, h: 1.62, z: -1.24 }
const price = (n: number) => 0.5 + 0.2 * Math.sin(n * 0.31) + 0.13 * Math.sin(n * 0.83 + 2) + 0.1 * (chance(n) - 0.5)
const UP = rgb("#5fd3a3")
const DOWN = rgb("#f07a5c")
const GOLD = rgb("#e8a33a")

/** Gold as it is cast: narrower at the top. */
function ingot() {
  const g = new THREE.BoxGeometry(1, 1, 1)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setXYZ(i, p.getX(i) * 0.8, p.getY(i), p.getZ(i) * 0.62)
  g.computeVertexNormals()
  return g
}
const GOODS: Spot[] = [
  [0.95, 0, 0.62],
  [1.62, 0, 0.25],
  [2.24, 0, 0.72],
]
const NODES: Spot[] = [
  [1.12, 1.18, 0.1],
  [1.68, 1.18, 0.1],
  [2.24, 1.18, 0.1],
  [0.98, 1.72, 0],
  [1.46, 1.72, 0],
  [1.94, 1.72, 0],
  [2.42, 1.72, 0],
  [1.4, 2.26, -0.1],
  [2.0, 2.26, -0.1],
]
const LINKS = [0, 1, 2].flatMap((a) => [3, 4, 5, 6].map((b) => [a, b] as const)).concat([3, 4, 5, 6].flatMap((a) => [7, 8].map((b) => [a, b] as const)))

export default class Trading implements Floor {
  private bars: Many
  private gold: Many
  private round: Many
  private nodes: Many
  private wires: Many
  private folk: Folk

  constructor(set: House, tint: THREE.Color) {
    const still = boxes(set, 16, 0.012)
    still.put(WALL.x, WALL.y, WALL.z - 0.06, WALL.w + 0.16, WALL.h + 0.16, 0.08, "#14161d")
    // A desk with two screens on it.
    still.put(-1.05, 0.55, 0.5, 1.7, 0.035, 0.66, "#e9e4da")
    for (const x of [-1.84, -0.26]) for (const z of [0.24, 0.76]) still.put(x, 0.27, z, 0.03, 0.54, 0.03, "#24272d")
    for (const x of [-1.42, -0.7]) {
      still.put(x, 0.84, 0.6, 0.6, 0.35, 0.022, "#1a1c22")
      still.put(x, 0.62, 0.62, 0.035, 0.13, 0.03, "#8d9198")
      still.put(x, 0.572, 0.6, 0.2, 0.012, 0.13, "#8d9198")
    }
    still.done()
    this.bars = new Many(set, new THREE.BoxGeometry(1, 1, 1), BARS * 2, { airy: true })
    this.gold = new Many(set, ingot(), 10, { paint: "shine = 1.6; rough = .2;" })
    this.round = new Many(set, new THREE.CylinderGeometry(0.5, 0.5, 1, 28), 7, {
      paint: /* glsl */ `
  float ring = step(.42, abs(abs(vLocal.y / vSize.y) - .02) ) + step(abs(abs(vLocal.y / vSize.y) - .17), .025);
  colour *= 1. - .45 * min(1., ring) * step(abs(vFace.y), .5);
  shine = .9;`,
    })
    this.nodes = new Many(set, new THREE.SphereGeometry(0.5, 16, 12), NODES.length + 9, { paint: "shine = .5;" })
    this.wires = new Many(set, new THREE.BoxGeometry(1, 1, 1), LINKS.length, { airy: true, paint: "shine = 0.;" })
    this.folk = new Folk(set, 2, tint, 1)
  }

  update(t: number, time: number) {
    // Prices come in from the right, and the wall moves on once it is full.
    const fill = span(t, 0.4, 2.4) * BARS
    const gone = Math.max(0, t - 2.4) * 1.6
    const [whole, rest] = [Math.floor(gone), gone % 1]
    for (let i = 0; i < BARS; i++) {
      const n = whole + i
      const [a, b] = [price(n), price(n + 1)]
      const x = WALL.x + ((i + 0.5 - rest) / BARS - 0.5) * WALL.w
      const grown = ease(fill, i, i + 2) * (i === 0 ? 1 - rest : 1)
      const y = WALL.y + ((a + b) / 2 - 0.5) * WALL.h * 0.95
      const tint = b >= a ? UP : DOWN
      const wick = Math.abs(b - a) + 0.05 + chance(n + 40) * 0.13
      this.bars.place(i, x, y, WALL.z + 0.03).size(i, 0.085 * grown, Math.max(0.03, Math.abs(b - a) * WALL.h) * grown, 0.05).tint(i, tint, 0.9)
      this.bars.place(BARS + i, x, y, WALL.z + 0.02).size(BARS + i, 0.018 * grown, wick * WALL.h * grown, 0.02).tint(BARS + i, tint, 0.6)
    }
    this.bars.flush()

    // The goods land.
    for (let i = 0; i < 10; i++) {
      const [row, k] = i < 6 ? [0, i] : i < 9 ? [1, i - 6] : [2, 0]
      const down = ease(t, 0.25 + i * 0.07, 0.6 + i * 0.07)
      const deep = row === 0 ? (k % 2 ? 0.17 : -0.17) : 0
      const across = row === 0 ? (Math.floor(k / 2) - 1) * 0.32 : row === 1 ? (k - 1) * 0.32 : 0
      this.gold.place(i, GOODS[0][0] + across * 0.9, 0.085 + row * 0.16 + (1 - down) * 2.2, GOODS[0][2] + deep).size(i, 0.27 * Math.min(1, down * 3), 0.155, row === 0 ? 0.32 : 0.36).tint(i, GOLD, 0.16)
    }
    this.gold.flush()
    for (let i = 0; i < 7; i++) {
      const down = ease(t, 0.5 + i * 0.09, 0.9 + i * 0.09)
      const lift = (1 - down) * 2.4
      const near = Math.min(1, down * 3)
      if (i < 3) this.round.place(i, GOODS[1][0] + [-0.2, 0.22, 0.02][i], 0.31 + (i === 2 ? 0.6 : 0) + lift, GOODS[1][2] + [0, 0.06, 0.02][i]).size(i, 0.4 * near, 0.58, 0.4 * near).tint(i, rgb("#35507a"))
      else this.round.place(i, GOODS[2][0], 0.09 + (i - 3) * 0.17 + lift, GOODS[2][2]).size(i, (0.56 - (i - 3) * 0.05) * near, 0.15, (0.56 - (i - 3) * 0.05) * near).tint(i, rgb("#e07a45"), 0.08)
    }
    this.round.flush()

    // The network wakes from the goods up, and thinks.
    const beat = (i: number) => 0.5 + 0.5 * Math.sin(time * 2.2 - NODES[i][1] * 5 + NODES[i][0])
    NODES.forEach(([x, y, z], i) => {
      const up = pop(t, 1.0 + (y - 1.1) * 0.6 + i * 0.03, 1.35 + (y - 1.1) * 0.6 + i * 0.03)
      this.nodes.place(i, x, y + Math.sin(time * 1.3 + i) * 0.015, z).size(i, 0.17 * up).tint(i, WHITE, 0.25 + 0.7 * beat(i))
    })
    LINKS.forEach(([a, b], i) => strand(this.wires, i, 1, NODES[a], NODES[b], 0, span(t, 1.2 + NODES[a][1] * 0.3, 1.6 + NODES[a][1] * 0.3), 0.014, GOLD, 0.7))
    this.wires.flush()
    for (let i = 0; i < 9; i++) {
      const go = (time * 0.55 + i / 9) % 1
      const from = GOODS[i % 3]
      const to = NODES[i % 3]
      const on = t > 1.4 ? Math.sin(go * Math.PI) : 0
      this.nodes.place(NODES.length + i, from[0] + (to[0] - from[0]) * go, 0.55 + go * (to[1] - 0.55), from[2] + (to[2] - from[2]) * go).size(NODES.length + i, 0.07 * on).tint(NODES.length + i, GOLD, 1)
    }
    this.nodes.flush()

    this.folk.veerAt(0.32, 0, 0.62, 1.34, Math.sin(time * 0.9) * 0.012, 0.35)
    this.folk.stand(0, -1.05, 0, 0.0, 1.3, WEAR[0], Math.sin(time * 0.7 + 1) * 0.012, 0.05, 0.06)
    this.folk.stand(1, -2.2, 0, -0.1, 1.3, WEAR[1], Math.sin(time * 0.8 + 2) * 0.012, 0.7)
    this.folk.flush()
  }
}
const WHITE = rgb("#fff2dc")
