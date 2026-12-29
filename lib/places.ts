import { projects } from "./projects"

/*
 * The places in the night city at the end of the page: one for each project, and the office from Experience.
 * MCX stands in the middle of them, always lit, and is not one of the eight there are to find.
 * Which of them this visitor has been to is kept in their own browser and sent nowhere.
 */

/** `project` is its place in the list of projects. The office has none. */
export type Place = { id: string; name: string; project: number | null; glow: string }

/** The colour of each place's own lights, bright enough to be seen in the dark. */
const GLOW: Record<string, string> = {
  educonnect: "#7db8ff",
  floodsight: "#4fd9a0",
  ims: "#ffab5e",
  nexgate: "#b48cff",
  educare: "#ffe07a",
  mindlink: "#ff8ba0",
  "websec-advisor": "#5ce6cf",
}
export const OFFICE = projects.length
export const places: Place[] = [
  ...projects.map((p, i) => ({ id: p.slug, name: p.title, project: i, glow: GLOW[p.slug] })),
  { id: "office", name: "Experience", project: null, glow: "#ffc98f" },
]

export const EXCHANGE = { name: "MCX", note: "Where I work now", glow: "#a9c8ff" }

const KEY = "portfolio-places"
/** One bit for each place. Anything that is not a place any more is forgotten. */
export const bitsOf = (saved: string | null) => {
  const ids = (saved ?? "").split(" ")
  return places.reduce((bits, p, i) => (ids.includes(p.id) ? bits | (1 << i) : bits), 0)
}
export const toSave = (bits: number) => places.filter((_, i) => bits & (1 << i)).map((p) => p.id).join(" ")
export const isLit = (bits: number, i: number) => (bits & (1 << i)) !== 0
export const litOf = (bits: number) => places.filter((_, i) => isLit(bits, i)).length

let bits: number | null = null
export function visited() {
  if (bits !== null) return bits
  try {
    bits = bitsOf(localStorage.getItem(KEY))
  } catch {
    bits = 0
  }
  return bits
}
/** Remember that this place has been seen. Without a memory to put it in, only until the page is closed. */
export function visit(i: number) {
  bits = visited() | (1 << i)
  try {
    localStorage.setItem(KEY, toSave(bits))
  } catch {}
  return bits
}

const NUMBERS = ["None", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight"]
/** The line under the city. */
export function told(bits: number) {
  const n = litOf(bits)
  if (n === 0) return "The eight places around MCX are dark. Open a project and its lights come on."
  if (n === places.length) return "All eight are lit. You’ve seen everything here."
  return `${NUMBERS[n]} of the eight places around MCX ${n === 1 ? "is" : "are"} lit. Open a dark one and its lights come on.`
}
