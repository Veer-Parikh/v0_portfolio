import { useSyncExternalStore } from "react"

export const LAYOUTS = ["shelf", "wave", "arc", "skewed"] as const
export type Layout = (typeof LAYOUTS)[number]

/** What the page and the 3D room tell each other. */
export type Stage = {
  /** The room is running, so controls that act on it make sense. */
  live: boolean
  /** Section currently on stage. */
  scene: string | null
  /** Project under the pointer, on the shelf or in the row of names. */
  hover: number | null
  layout: Layout
  /** Project the tour is showing. */
  station: number | null
  /** Role on show, the one whose card the reader has reached. */
  role: number
  /** Place the reader asked for from the page, until the room has taken them there. */
  wanted: { kind: "station" | "role" | "part" | "group"; index: number } | null
  /** Group of tools whose light is open, and the one tool that is pointed at. */
  group: number | null
  tool: number | null
  /** Places in the night city that have been visited, one bit each, and the one that is pointed at. */
  lit: number
  place: number | null
  /** Goes up by one each time light should run through the rings. */
  pulse: number
  /** Going back to the shelf from a project, so return to where it was left. */
  returning: boolean
  /** Project being opened while its page is still on the way. */
  opening: number | null
}

let state: Stage = {
  live: false,
  scene: null,
  hover: null,
  layout: "shelf",
  station: null,
  role: 0,
  wanted: null,
  group: null,
  tool: null,
  lit: 0,
  place: null,
  pulse: 0,
  returning: false,
  opening: null,
}
const initial = state
const listeners = new Set<() => void>()

export const getStage = () => state

export function setStage(patch: Partial<Stage>) {
  if ((Object.keys(patch) as (keyof Stage)[]).every((k) => Object.is(state[k], patch[k]))) return
  state = { ...state, ...patch }
  listeners.forEach((f) => f())
}

export function subscribe(f: () => void) {
  listeners.add(f)
  return () => {
    listeners.delete(f)
  }
}

export function useStage<T>(select: (s: Stage) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => select(state),
    () => select(initial),
  )
}
