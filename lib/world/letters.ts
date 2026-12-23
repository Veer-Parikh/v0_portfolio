import * as THREE from "three"
import { projects } from "../projects"
import { rooms } from "../rooms"
import type { Collection, WorkScore } from "./collection"
import { GLYPHS, LINES } from "./glyphs"
import type { Shadows } from "./ground"
import { DISTANCE, type View } from "./kit"
import { enamel } from "./materials"
import { chance, clamp, easeOutBack, smooth } from "./math"

/*
 * Each project's name, standing on the floor behind its disc. The letters get up as the disc
 * rolls in and are knocked flat as it leaves.
 */

const DEEP = 0.1

/** Outline commands to shapes, scaled so the capital height is about 1. */
function glyph(path: string) {
  const s = new THREE.ShapePath()
  const k = 1 / 720
  for (const [, op, args] of path.matchAll(/([MLQCZ])([^MLQCZ]*)/g)) {
    const n = args.trim().split(/\s+/).map((v) => Number(v) * k)
    if (op === "M") s.moveTo(n[0], n[1])
    else if (op === "L") s.lineTo(n[0], n[1])
    else if (op === "Q") s.quadraticCurveTo(n[0], n[1], n[2], n[3])
    else if (op === "C") s.bezierCurveTo(n[0], n[1], n[2], n[3], n[4], n[5])
  }
  return new THREE.ExtrudeGeometry(s.toShapes(), {
    depth: DEEP,
    curveSegments: 7,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.008,
    bevelSegments: 2,
  }).translate(0, 0, -DEEP / 2)
}

type Letter = { mesh: THREE.Mesh; x: number; wide: number; row: number; seed: number }
type Name = { group: THREE.Group; letters: Letter[]; width: number; rows: number; tail: number; material: THREE.ShaderMaterial }

export class Letters {
  readonly group = new THREE.Group()
  private names: Name[] = []

  constructor() {
    const shapes = new Map<string, THREE.BufferGeometry>()
    projects.forEach((p, i) => {
      const material = enamel(rooms[i])
      const group = new THREE.Group()
      const letters: Letter[] = []
      p.lines.forEach((line, row) => {
        ;[...line].forEach((ch, i) => {
          if (!shapes.has(ch)) shapes.set(ch, glyph(GLYPHS[ch]))
          const mesh = new THREE.Mesh(shapes.get(ch), material)
          const x = LINES[line].at[i] / 720
          const next = i + 1 < line.length ? LINES[line].at[i + 1] : LINES[line].width
          group.add(mesh)
          letters.push({ mesh, x, wide: next / 720 - x, row, seed: letters.length + p.title.length * 7 })
        })
      })
      group.visible = false
      this.group.add(group)
      this.names.push({ group, letters, material, rows: p.lines.length, tail: /[gjpqy]/.test(p.lines.at(-1)!) ? 0.2 : 0, width: Math.max(...p.lines.map((l) => LINES[l].width)) / 720 })
    })
  }

  update(view: View, score: WorkScore, stage: Collection["stage"], home: boolean, dt: number) {
    const at = score.station + (score.exit > 0 ? score.exit : 0)
    this.names.forEach((name, i) => {
      // 1 while standing. Up during the second half of the disc's arrival, down as it goes.
      const d = at - i
      let up = d < 0 ? smooth(-0.46, -0.06, d) : 1 - smooth(0.05, 0.42, d)
      if (i === 0) up *= smooth(0.72, 1, score.unbox)
      const u = name.material.uniforms.uFade
      u.value = home ? Math.min(1, u.value + dt * 4) : Math.max(0, u.value - dt * 5)
      name.group.visible = up > 0.001 && u.value > 0
      if (!name.group.visible) return

      // Size to the space left of the disc's middle, standing well back in the room.
      const z = view.tall ? -1.4 : -3.4
      const k = DISTANCE / (DISTANCE - z)
      const left = -view.half + (view.tall ? 0.16 : (view.half * 2 * 64) / view.w)
      const right = view.tall ? view.half - 0.14 : stage.x - stage.r * 1.04
      const leading = 1.08
      const rows = 1 + (name.rows - 1) * leading + name.tail
      // On phones a name fills the space between the header and its disc.
      const floor = stage.y + stage.r + 0.1
      const space = stage.top - floor
      const tallest = view.tall ? Math.min(0.74, space / rows) : 2.05 / name.rows ** 0.55
      const size = Math.min((right - left) / name.width, tallest)
      const foot = (view.tall ? floor + (space - size * rows) * 0.4 : -0.94) + name.tail * size
      name.group.position.set(left / k, foot / k, z)
      name.group.scale.setScalar(size / k)

      name.letters.forEach((l) => {
        // The wave starts at the disc and runs away from it.
        const reach = clamp(1 - (l.x + l.wide / 2) / name.width)
        const order = reach * 0.5 + chance(l.seed) * 0.1
        const t = clamp((up - order * 0.62) / 0.38)
        const rise = d < 0 || (i === 0 && score.unbox < 1) ? easeOutBack(t, 1.9) : t * t * (3 - 2 * t)
        const row = name.rows - 1 - l.row
        l.mesh.position.set(l.x, row * leading, 0)
        // Hinged on the floor, falling away from the reader.
        l.mesh.rotation.set((rise - 1) * 1.52, (1 - t) * (chance(l.seed + 5) - 0.5) * 0.9, (1 - t) * (chance(l.seed + 9) - 0.5) * 0.5, "YXZ")
        l.mesh.scale.set(1, Math.max(0.001, smooth(0, 0.25, t)), 1)
        l.mesh.visible = t > 0.004
      })
    })
  }

  shadows(s: Shadows, view: View, score: WorkScore) {
    if (view.tall) return
    const at = score.station + score.exit
    this.names.forEach((name, i) => {
      if (!name.group.visible) return
      const up = 1 - clamp(Math.abs(at - i) * 2.6)
      const { position: p, scale } = name.group
      const w = name.width * scale.x
      s.floor(p.x + w / 2, p.y - 0.01, p.z - 0.15, w * 0.62, 1.1, 0.3 * up * smooth(0.8, 1, score.unbox) * name.material.uniforms.uFade.value)
    })
  }
}
