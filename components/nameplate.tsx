import type { CSSProperties } from "react"
import { site } from "@/lib/content"
import { drawing, FILL, PITCH, words } from "@/lib/lettering"

/** Between the two words when they share a line, in letter heights. */
const SPACE = 0.3
const drawn = words.map((w) => ({ wide: w.wide, ...drawing(w.letters) }))
const sizes = {
  "--space": `${SPACE}em`,
  "--line": words.reduce((sum, w) => sum + w.wide, SPACE * (words.length - 1)).toFixed(4),
  "--word": Math.max(...words.map((w) => w.wide)).toFixed(4),
}

const letters = drawn.map((w) => (
  <svg key={w.wide} viewBox={`0 0 ${(w.wide * 100).toFixed(2)} 100`} width={`${w.wide.toFixed(4)}em`} height="1em" aria-hidden="true">
    <path d={w.body} />
    <path d={w.grooves} strokeWidth={(PITCH * FILL * 100).toFixed(2)} />
  </svg>
))

/** Veer's name as the page draws it. The room stands the same letters up in the same place. */
export default function Nameplate() {
  return (
    <h1 id="name" className="nameplate" style={sizes as CSSProperties}>
      <span className="unseen">{site.name}</span>
      {letters}
    </h1>
  )
}
/** The same letters on the title that comes before it. The heading says the name, so these are only a picture. */
export function TitleName() {
  return (
    <div className="nameplate" style={sizes as CSSProperties} aria-hidden="true">
      {letters}
    </div>
  )
}
