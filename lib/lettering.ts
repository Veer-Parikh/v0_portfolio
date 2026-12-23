/*
 * Veer's name, drawn rather than typed. Every letter is one or two broad strokes that go straight
 * or turn, with grooves running along them like the ones on a disc. The page draws the strokes flat
 * and the room stands the same strokes up, so the two always match.
 *
 * Everything is measured in heights of a capital letter, from the line the letters stand on.
 */

/** From one groove to the next, and how much of that is groove. */
export const PITCH = 0.0332
export const FILL = 0.56
/** Bare edge outside the outermost grooves. */
export const EDGE = 0.017

/** One straight run or turn of the pen. A turn's radius is positive to the left; a run has none. */
type Step = { x: number; y: number; angle: number; length: number; radius: number }
export type Stroke = { steps: Step[]; grooves: number; closed?: boolean }
export type Letter = {
  char: string
  /** Distance from the start of the word, and width. */
  x: number
  wide: number
  strokes: Stroke[]
  /** The disc over an i, drawn about its own middle. */
  dot?: { x: number; y: number; stroke: Stroke }
}
export type Word = { letters: Letter[]; wide: number }

/** Half the width of a stroke. */
export const halfOf = (s: Stroke) => (s.grooves * PITCH) / 2 + EDGE

/** Where the pen is, and its direction, some way along a step and `across` to the left of it. */
export function at({ x, y, angle, radius }: Step, along: number, across = 0) {
  if (!radius) {
    const [c, s] = [Math.cos(angle), Math.sin(angle)]
    return { x: x + c * along - s * across, y: y + s * along + c * across, angle }
  }
  const a = angle + along / radius
  return {
    x: x - Math.sin(angle) * radius + Math.sin(a) * (radius - across),
    y: y + Math.cos(angle) * radius - Math.cos(a) * (radius - across),
    angle: a,
  }
}
/** Ends are cut level or upright, whichever is nearer to square. How much further a line `across` runs to meet it. */
export function slant(angle: number, across: number) {
  const [c, s] = [Math.cos(angle), Math.sin(angle)]
  return Math.abs(s) >= Math.abs(c) ? (-c * across) / s : (s * across) / c
}

// ---------- The alphabet ---------------------------------------------------------------

const DEGREE = Math.PI / 180
const GROOVES = 5
/** Half a stroke, a round letter's width, the height of small letters, and the radius of a bowl. */
const H = halfOf({ steps: [], grooves: GROOVES })
const ROUND = 0.6
const SMALL = 0.86
const BOWL = ROUND / 2 - H

/** Goes straight and turns, so that every line beside its path is exact. */
function pen(x: number, y: number, degrees: number) {
  let angle = degrees * DEGREE
  const steps: Step[] = []
  const add = (length: number, radius: number) => {
    const step = { x, y, angle, length, radius }
    if (length > 1e-6) steps.push(step)
    ;({ x, y, angle } = at(step, length))
    return tool
  }
  const tool = {
    go: (length: number) => add(length, 0),
    /** Left is positive. */
    turn: (degrees: number, radius: number) => add(Math.abs(degrees) * DEGREE * radius, Math.sign(degrees) * radius),
    /** Go straight until reaching this place. */
    toX: (to: number) => add((to - x) / Math.cos(angle), 0),
    toY: (to: number) => add((to - y) / Math.sin(angle), 0),
    get x() {
      return x
    },
    done: (): Stroke => ({ steps, grooves: GROOVES }),
  }
  return tool
}

/** The bowl of an e. Turned upside down, it is an a. */
const bowl = () => {
  const bar = H * 4 + 0.07 - H
  return pen(H * 2, bar, 0)
    .toX(ROUND - H - (SMALL - H - BOWL - bar))
    .turn(90, SMALL - H - BOWL - bar)
    .turn(180, BOWL)
    .toY(H + BOWL)
    .turn(90, BOWL)
    .toX(ROUND)
    .done()
}
const upsideDown = (s: Stroke): Stroke => ({
  ...s,
  steps: s.steps.map((p) => ({ ...p, x: ROUND - p.x, y: SMALL - p.y, angle: p.angle + Math.PI })),
})
const stem = (height: number, x = H) => pen(x, 0, 90).toY(height).done()

type Shape = Pick<Letter, "wide" | "strokes" | "dot">
const ALPHABET: Record<string, () => Shape> = {
  V() {
    const lean = 15.4
    const [c, s] = [Math.cos(lean * DEGREE), Math.sin(lean * DEGREE)]
    const r = H * 1.06
    const p = pen(H / c, 1, lean - 90)
      .toY(r + H - r * s)
      .turn(180 - lean * 2, r)
      .toY(1)
    return { strokes: [p.done()], wide: p.x + H / c }
  },
  e: () => ({ strokes: [bowl()], wide: ROUND }),
  a: () => ({ strokes: [upsideDown(bowl())], wide: ROUND }),
  r: () => ({ strokes: [pen(H, 0, 90).toY(SMALL - H - BOWL).turn(-90, BOWL).toX(0.48).done()], wide: 0.48 }),
  P: () => ({
    strokes: [
      pen(H, 0, 90)
        .toY(1 - H - BOWL)
        .turn(-180, BOWL)
        .go(0.04)
        .turn(-90, BOWL)
        .toX(H * 2)
        .done(),
    ],
    wide: ROUND,
  }),
  i() {
    // Two grooves round a hole: the smallest disc in the room.
    const ring = { grooves: 2, closed: true }
    const r = 0.125
    const middle = r - halfOf({ steps: [], ...ring })
    const stroke = { ...pen(middle, 0, 90).turn(180, middle).turn(180, middle).done(), ...ring }
    return { strokes: [stem(0.69, r)], wide: r * 2, dot: { x: r, y: 1 - r, stroke } }
  },
  k() {
    const lean = 50 * DEGREE
    const r = H * 1.06
    const waist = SMALL / 2
    // The arm comes down, turns against the stem and becomes the leg.
    const high = SMALL - waist - r * Math.cos(lean)
    const p = pen(H * 3 + r + 0.004 - r * Math.sin(lean) + high / Math.tan(lean), SMALL, 230)
      .toY(waist + r * Math.cos(lean))
      .turn(80, r)
      .toY(0)
    return { strokes: [stem(1), p.done()], wide: p.x + H / Math.sin(lean) }
  },
  h: () => ({
    strokes: [
      stem(1),
      pen(H * 2, SMALL - H, 0)
        .toX(ROUND - H - BOWL)
        .turn(-90, BOWL)
        .toY(0)
        .done(),
    ],
    wide: ROUND,
  }),
}

/** Space between letters, and what some pairs need less or more of to look even. */
const GAP = 0.07
const PAIRS: Record<string, number> = { Ve: -0.03, ar: 0.005, ri: -0.01, ik: 0.015, kh: 0.01 }

function set(text: string): Word {
  let x = 0
  const letters = [...text].map((char, i): Letter => {
    x += PAIRS[text.slice(i - 1, i + 1)] ?? 0
    const letter = { char, x, ...ALPHABET[char]() }
    x += letter.wide + GAP
    return letter
  })
  return { letters, wide: x - GAP }
}
/** One group of letters for each word, so that they can go side by side or one above the other. */
export const words = ["Veer", "Parikh"].map(set)

// ---------- Flat, for the page ---------------------------------------------------------

/** Hundredths of a letter's height, counted down from the top as pictures are. */
const across = (v: number) => String(Math.round(v * 1e4) / 100)
const down = (v: number) => across(1 - v)

/** The line running `off` to the left of a stroke's middle, as picture commands. */
function line(s: Stroke, off: number, [ox, oy]: [number, number], { inset = 0, back = false, on = false } = {}) {
  const last = s.steps.length - 1
  const cut = (step: Step, along: number) => (s.closed ? 0 : slant(at(step, along).angle, off))
  const point = (step: Step, along: number) => {
    const p = at(step, along, off)
    return `${across(p.x + ox)} ${down(p.y + oy)}`
  }
  const start = point(s.steps[0], cut(s.steps[0], 0) + inset)
  const ends = s.steps.map((p, i) => point(p, i < last ? p.length : p.length + cut(p, p.length) - inset))
  const move = ({ radius }: Step, to: string) => {
    if (!radius) return `L${to}`
    const r = across(Math.abs(radius - off))
    return `A${r} ${r} 0 0 ${radius > 0 === back ? 1 : 0} ${to}`
  }
  const stops = [start, ...ends]
  const runs = s.steps.map((p, i) => move(p, stops[back ? i : i + 1]))
  if (back) runs.reverse()
  return (on ? "L" : "M") + (back ? stops[last + 1] : start) + runs.join("")
}

/** Letters as two pictures: the shapes to fill, and the grooves to draw over them as lines. */
export function drawing(letters: Letter[]) {
  let body = ""
  let grooves = ""
  const add = (s: Stroke, place: [number, number]) => {
    const half = halfOf(s)
    body += line(s, half, place) + (s.closed ? "Z" : "") + line(s, -half, place, { back: true, on: !s.closed }) + "Z"
    for (let i = 0; i < s.grooves; i++) {
      const inset = s.closed ? 0 : EDGE + (PITCH * FILL) / 2
      grooves += line(s, (i + 0.5) * PITCH + EDGE - half, place, { inset }) + (s.closed ? "Z" : "")
    }
  }
  for (const l of letters) {
    for (const s of l.strokes) add(s, [l.x, 0])
    if (l.dot) add(l.dot.stroke, [l.x + l.dot.x, l.dot.y])
  }
  return { body, grooves }
}
