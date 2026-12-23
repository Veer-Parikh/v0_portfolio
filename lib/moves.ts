import { getStage, setStage, type Stage } from "./stage"
import type { Mode } from "./world/collection"

/*
 * Changing page takes a moment: the text leaves, the router is told, and then the page changes.
 * The reader can ask for something else at any point in that, and the last thing they ask for wins.
 */

/** How long the text takes to leave, in milliseconds. */
const LEAVING = 220

/** Runs while the text leaves. The router has not been told yet. */
let waiting: ReturnType<typeof setTimeout> | undefined
/** Where the router has been sent, until that page is here. */
let bound: string | null = null

const hide = (text: boolean) => document.documentElement.classList.toggle("leaving", text)
const halt = () => {
  clearTimeout(waiting)
  waiting = undefined
}

/** Go somewhere. `patch` tells the room where, so that the objects start moving at once. */
export function move(href: string, patch: Partial<Stage>, push: () => void) {
  halt()
  if (!getStage().live) return push()
  // They have not left yet, and this is where they want to be.
  if (!bound && href === location.pathname) return stay()
  setStage({ opening: null, returning: false, ...patch })
  hide(true)
  if (href === bound) return
  waiting = setTimeout(() => {
    waiting = undefined
    push()
    bound = href
    // The page will not change for this one: it is a place on this page, or it calls off a move
    // to one that was slow to load.
    if (href.split("#")[0] === location.pathname) stay()
  }, LEAVING)
}

/** Stay on this page: call off a move that has not gone through, and bring the text back. */
export function stay() {
  halt()
  bound = null
  setStage({ opening: null, returning: false })
  hide(false)
}

/**
 * Where the room should be going: wherever the reader has asked for, even before that page is here.
 * It can only set off for home early if it has seen where things stand on that page.
 */
export function heading(place: Mode, knowsHome: boolean): Mode {
  const { opening, returning } = getStage()
  if (opening !== null) return { kind: "project", index: opening }
  return returning && knowsHome ? { kind: "home" } : place
}

/** Another page is here. If the reader has asked for the next one already, it is only passed through. */
export function arrived() {
  bound = null
  if (!waiting) stay()
}
