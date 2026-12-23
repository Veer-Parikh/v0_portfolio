/*
 * Lights on or off. The site follows the visitor's computer until they flip the switch, and
 * remembers what they chose. The colours themselves are in rooms.ts.
 */

export type Theme = "light" | "dark"

const KEY = "portfolio-theme"
const DARK = "(prefers-color-scheme: dark)"

/** What a visitor chose comes before what their computer is set to. */
export const themeFor = (saved: string | null, system: Theme): Theme => (saved === "light" || saved === "dark" ? saved : system)
/** What to remember. Nothing once it is the computer's own setting again, so that it is followed from then on. */
export const toSave = (theme: Theme, system: Theme) => (theme === system ? null : theme)

/** Runs before the first paint, so that nobody sees the page in the wrong one. */
export const chooseTheme = `(function(d){var t;try{t=localStorage.getItem("${KEY}")}catch(e){}d.dataset.theme=t==="light"||t==="dark"?t:matchMedia("${DARK}").matches?"dark":"light"})(document.documentElement)`

const system = (): Theme => (matchMedia(DARK).matches ? "dark" : "light")
function saved() {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

let theme: Theme = typeof document === "undefined" ? "light" : themeFor(document.documentElement.dataset.theme ?? null, system())
const listeners = new Set<() => void>()
type Show = (change: () => void) => void
const atOnce: Show = (change) => change()
let show = atOnce

export const getTheme = () => theme
export function subscribe(f: () => void) {
  listeners.add(f)
  return () => {
    listeners.delete(f)
  }
}

/** Let the room show a change of lights in its own way for as long as it runs. Without it, the page just changes. */
export function showWith(f: Show) {
  show = f
  return () => {
    if (show === f) show = atOnce
  }
}

/** The browser's own bars take the colour of whatever they are next to. */
export function tint(colour: string) {
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) meta.setAttribute("content", colour)
}

/** Put the theme on the page. The script above has done it already, but React can take it off again in development. */
export const wear = () => {
  document.documentElement.dataset.theme = theme
}
function turn(next: Theme) {
  if (next === theme) return
  theme = next
  show(wear)
  listeners.forEach((f) => f())
}

export function setTheme(next: Theme) {
  try {
    const keep = toSave(next, system())
    if (keep) localStorage.setItem(KEY, keep)
    else localStorage.removeItem(KEY)
  } catch {
    // Nothing can be saved here, so it lasts as long as the page is open.
  }
  turn(next)
}

/** Keep up with the computer's setting, and with this site in other tabs. */
export function followTheme() {
  const listening = new AbortController()
  const { signal } = listening
  const follow = () => turn(themeFor(saved(), system()))
  matchMedia(DARK).addEventListener("change", follow, { signal })
  addEventListener("storage", follow, { signal })
  // Also after coming back to a page the browser had put aside.
  addEventListener("pageshow", (e) => e.persisted && follow(), { signal })
  return () => listening.abort()
}
