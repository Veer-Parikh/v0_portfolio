/*
 * Which opening this visit gets. Every load of the site picks one at random, but never the one it
 * showed last, so that a reload always shows something new. What they do is in world/.
 */

export const OPENINGS = ["grooves", "pieces", "player"] as const
export type Opening = (typeof OPENINGS)[number]

const KEY = "portfolio-opening"

/** Runs before the first paint, so that the page arrives with the right words. `?opening=player` asks for a particular one. */
export const chooseOpening = `(function(d){var all=${JSON.stringify(OPENINGS)},last,o=new URLSearchParams(location.search).get("opening");try{last=localStorage.getItem("${KEY}")}catch(e){}if(all.indexOf(o)<0){all=all.filter(function(n){return n!==last});o=all[Math.floor(Math.random()*all.length)]}try{localStorage.setItem("${KEY}",o)}catch(e){}d.dataset.opening=o})(document.documentElement)`

/** The one the script above picked. React can take it off the page in development, so it is kept here. */
const picked = typeof document === "undefined" ? undefined : document.documentElement.dataset.opening
export const opening: Opening = OPENINGS.find((o) => o === picked) ?? "grooves"
/** Put it back on the page. */
export const announce = () => {
  document.documentElement.dataset.opening = opening
}
