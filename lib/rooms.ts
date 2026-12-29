import type { CSSProperties } from "react"
import { journey, roles } from "./content"
import { projects } from "./projects"
import type { Theme } from "./theme"

/* Every room's colours, with the lights on and off. */

export type Paint = { wall: string; ink: string }
export type Room = { name: string } & Record<Theme, Paint>

/** The page's own colours. globals.css has the same ones. */
export const page = {
  light: { ground: "#e6e9ed", ink: "#17191e", soft: "#555b66", line: "#c6cbd3" },
  dark: { ground: "#14171d", ink: "#e6e9ed", soft: "#a9afba", line: "#373c47" },
}

export const HOME: Room = {
  name: "Home",
  light: { wall: page.light.ground, ink: page.light.ink },
  dark: { wall: page.dark.ground, ink: page.dark.ink },
}
const night = { wall: "#08090b", ink: "#f3f4f6" }
/** Contact, where it is always night. */
export const NIGHT: Room = { name: "Night", light: night, dark: night }

/** One for each project, in the same order. */
export const rooms: Room[] = projects.map((p) => ({ name: p.title, light: { wall: p.room, ink: p.ink }, dark: p.dark }))

/** A wall for each strap, all equally bright: with the lights off, and with them on. */
const WALLS: Record<string, [dark: string, light: string]> = {
  "djsce-acm": ["#512f4e", "#e6c0e2"],
  "dj-unicode": ["#333859", "#c6cae9"],
  "branding-catalyst": ["#283e47", "#afd1e1"],
  "express-rupya": ["#453927", "#e0c8aa"],
  svkm: ["#234039", "#a6d6c9"],
  mcx: ["#50332e", "#e6c4bf"],
}
/** The rooms along the lanyard, in the order Experience tells the roles. */
export const straps: Room[] = journey.map((i) => {
  const [dark, light] = WALLS[roles[i].id]
  return { name: roles[i].org, light: { wall: light, ink: page.light.ink }, dark: { wall: dark, ink: night.ink } }
})

/** For the part of the page that stands in a room of its own, together with the class `painted`. */
export const painted = ({ light, dark }: Room) => {
  return { "--wall-light": light.wall, "--wall-dark": dark.wall, "--ink-light": light.ink, "--ink-dark": dark.ink } as CSSProperties
}

/** With the lights off, the pointer's lamp brightens a wall by this share of its own colour, and this much on top. */
export const LAMP = { share: 0.6, more: 0.02 }
/** A wall where that lamp is brightest. */
export const lampOn = (wall: number[]) => wall.map((c) => c + c * LAMP.share + LAMP.more)
