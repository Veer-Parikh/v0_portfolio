import type { CSSProperties } from "react"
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

/** For the part of the page that belongs to a project, together with the class `painted`. */
export const painted = (i: number) => {
  const { light, dark } = rooms[i]
  return { "--wall-light": light.wall, "--wall-dark": dark.wall, "--ink-light": light.ink, "--ink-dark": dark.ink } as CSSProperties
}

/** With the lights off, the pointer's lamp brightens a wall by this share of its own colour, and this much on top. */
export const LAMP = { share: 0.6, more: 0.02 }
/** A wall where that lamp is brightest. */
export const lampOn = (wall: number[]) => wall.map((c) => c + c * LAMP.share + LAMP.more)
