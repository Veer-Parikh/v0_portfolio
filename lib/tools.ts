import { skills } from "./content"
import { projects } from "./projects"

/* Every tool in the stack, with the projects that say they were built with it. */

/** Where a project names the product and the list names what kind of thing it is. */
const KIND: Record<string, string> = { Pinecone: "Vector databases" }

/** The six colours of the stack, one for each group in the order they are listed, from 0 to 255. */
export const HUES = [
  [255, 74, 66],
  [255, 146, 48],
  [255, 214, 74],
  [88, 220, 120],
  [52, 170, 255],
  [164, 104, 255],
] as const

export type Tool = {
  name: string
  /** Its group, its place in there, and how many that group has. */
  group: number
  place: number
  of: number
  /** Projects, by their number in the collection. */
  used: number[]
  /** Its own colour in the spectrum, from 0 to 1. */
  hue: [number, number, number]
}

/** A colour that far along the spectrum, where every whole number is the middle of a group. */
function hue(at: number) {
  const v = Math.min(HUES.length - 1, Math.max(0, at))
  const i = Math.min(HUES.length - 2, Math.floor(v))
  return [0, 1, 2].map((k) => (HUES[i][k] + (HUES[i + 1][k] - HUES[i][k]) * (v - i)) / 255) as [number, number, number]
}

export const tools: Tool[] = skills.flatMap(({ items }, group) =>
  items.map((name, place) => ({
    name,
    group,
    place,
    of: items.length,
    used: projects.flatMap((p, i) => (p.tools.some((t) => (KIND[t] ?? t) === name) ? [i] : [])),
    hue: hue(group + (place + 0.5) / items.length - 0.5),
  })),
)

/** A colour of the spectrum, light enough to read as text on black. */
export const legible = (c: readonly number[]) => `rgb(${c.map((v) => Math.round((v + (1 - v) * 0.42) * 255)).join(" ")})`
export const groupHue = (i: number) => legible(HUES[i].map((v) => v / 255))
