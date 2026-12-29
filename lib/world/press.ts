import { highlights, journey, roles } from "../content"
import type { Opening } from "../opening"
import { projects } from "../projects"
import { FACT_SHEET, PASS_SHEET, paintFact, paintInsert, paintLabel, paintPassBack, paintPassFront, paintRings, paintSheet, paintWoven, type Art, type Ctx, type Picture } from "./art"
import { readSleeve } from "./sleeve"

export { face } from "./art"

type Face = { src: string; weight: string; stretch: string }
export type Faces = { sans: Face; serif: Face }
export type Order = {
  faces?: Faces
  /** Phones get smaller passes and rings. */
  small: boolean
  /** Project to print before everything else, when the visit starts on its page. */
  first: number | null
  /** Only one of the openings has anything to print. */
  opening: Opening
}
export type Printed = { name: string; bitmap: ImageBitmap }
type Job = {
  name: string
  w: number
  h: number
  paint(ctx: Ctx, photo: Picture, sleeve: Art): void
  photo?: string
  sleeve?: string
}

function jobs({ small, first, opening }: Order): Job[] {
  const list: Job[] = []
  const add = (name: string, w: number, h: number, paint: Job["paint"], from: Pick<Job, "photo" | "sleeve"> = {}) => list.push({ name, w, h, paint, ...from })
  const sleeve = (i: number) => ({ sleeve: projects[i].art })
  const label = (i: number) => add(`label/${i}`, 1024, 1024, (c, _, art) => paintLabel(c, projects[i], art), sleeve(i))
  const sheet = (i: number) => add(`sheet/${i}`, 1024, 1024, (c, _, art) => paintSheet(c, projects[i], art), sleeve(i))
  const insert = (i: number) => add(`insert/${i}`, 1024, 896, (c, site, art) => paintInsert(c, projects[i], art, site), { ...sleeve(i), photo: projects[i].site })

  if (first !== null) [label, sheet, insert].forEach((make) => make(first))
  const rest = projects.map((_, i) => i).filter((i) => i !== first)
  for (const i of rest) {
    label(i)
    sheet(i)
  }
  if (opening === "grooves") Object.keys(highlights).forEach((_, i) => add(`fact/${i}`, ...FACT_SHEET, (c) => paintFact(c, i)))
  rest.forEach(insert)
  const k = small ? 0.75 : 1
  const pass = (name: string, paint: Job["paint"], photo?: string) =>
    add(name, PASS_SHEET[0] * k, PASS_SHEET[1] * k, (c, picture) => (c.scale(k, k), paint(c, picture, null)), { photo })
  roles.forEach((r, i) => pass(`front/${i}`, (c, photo) => paintPassFront(c, r, photo, i + 1), r.photo))
  add("woven", small ? 1024 : 2048, (small ? 96 : 192) * roles.length, (c) => paintWoven(c, journey.map((i) => roles[i].org)))
  add("rings", small ? 2048 : 4096, small ? 384 : 768, paintRings)
  roles.forEach((r, i) => pass(`back/${i}`, (c) => paintPassBack(c, r, i + 1)))
  return list
}
/** How many pieces the opening scene cannot do without. */
export const URGENT = { home: projects.length * 2, project: 3 }

/** Fetch something once however many pieces use it. Without it a piece is still printed, only plainer. */
function library<T>(open: (answer: Response) => Promise<T>) {
  const shelf = new Map<string, Promise<T | null>>()
  return (src?: string): Promise<T | null> => {
    if (!src) return Promise.resolve(null)
    if (!shelf.has(src))
      shelf.set(
        src,
        fetch(src)
          .then((answer) => (answer.ok ? open(answer) : Promise.reject(new Error(`Status ${answer.status}`))))
          .catch((error) => (console.warn(`Printing without ${src}.`, error), null)),
      )
    return shelf.get(src)!
  }
}

function surface(w: number, h: number): Ctx {
  const canvas = typeof OffscreenCanvas === "undefined" ? Object.assign(document.createElement("canvas"), { width: w, height: h }) : new OffscreenCanvas(w, h)
  // Opaque and in ordinary memory: by far the quickest kind to copy to the graphics card.
  return canvas.getContext("2d", { alpha: false, willReadFrequently: true }) as Ctx
}

/** Paint everything in order, handing each piece over as it is finished. */
export async function printAll(order: Order, send: (p: Printed) => void, stopped = () => false) {
  const photos = library(async (answer) => createImageBitmap(await answer.blob()))
  const sleeves = library(async (answer) => readSleeve(await answer.text()))
  const list = jobs(order)
  for (const { photo, sleeve } of list) {
    photos(photo)
    sleeves(sleeve)
  }
  for (const job of list) {
    const [photo, sleeve] = await Promise.all([photos(job.photo), sleeves(job.sleeve)])
    if (stopped()) return
    const ctx = surface(job.w, job.h)
    job.paint(ctx, photo, sleeve)
    const bitmap = await createImageBitmap(ctx.canvas, { imageOrientation: "flipY", premultiplyAlpha: "none", colorSpaceConversion: "none" })
    send({ name: job.name, bitmap })
  }
}
