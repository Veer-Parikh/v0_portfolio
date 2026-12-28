import { contact, highlights, skills, type Role } from "../content"
import type { Project } from "../projects"
import { chance } from "./math"
import { SLEEVE, type Sleeve } from "./sleeve"

/* The artwork on every object, drawn with canvas. Runs in a worker, so nothing here may touch the page. */

export type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
export type Picture = ImageBitmap | null
export type Art = Sleeve | null

/** The site's two typefaces, as this thread knows them. */
export const face = { sans: "sans-serif", serif: "serif" }

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}
const readable = (on: string, choices: string[]) => [...choices].sort((a, b) => contrast(on, b) - contrast(on, a))[0]

/** Cover-fit a picture into a rectangle around a focal point. */
function cover(ctx: Ctx, img: ImageBitmap, x: number, y: number, w: number, h: number, focus = [0.5, 0.5]) {
  const k = Math.max(w / img.width, h / img.height)
  const sw = w / k
  const sh = h / k
  ctx.drawImage(img, (img.width - sw) * focus[0], (img.height - sh) * focus[1], sw, sh, x, y, w, h)
}
/** Draw sleeve art to fill a square. */
function sketch(ctx: Ctx, art: Sleeve, x: number, y: number, size: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size / SLEEVE, size / SLEEVE)
  ctx.strokeStyle = art.color
  ctx.lineWidth = art.width
  ctx.miterLimit = 4
  ctx.stroke(new Path2D(art.d))
  ctx.restore()
}
function type(ctx: Ctx, weight: number, size: number, family: string, narrow = false) {
  if ("fontStretch" in ctx) ctx.fontStretch = narrow ? "semi-condensed" : "normal"
  if ("letterSpacing" in ctx) ctx.letterSpacing = narrow ? `${-size * 0.022}px` : "0px"
  ctx.font = `${weight} ${size}px ${family}`
}
function wrapText(ctx: Ctx, text: string, x: number, y: number, width: number, leading: number) {
  let line = ""
  for (const word of text.split(" ")) {
    if (line && ctx.measureText(`${line} ${word}`).width > width) {
      ctx.fillText(line, x, y)
      line = word
      y += leading
    } else line = line ? `${line} ${word}` : word
  }
  ctx.fillText(line, x, y)
  return y
}

export function paintLabel(ctx: Ctx, p: Project, art: Art) {
  const S = ctx.canvas.width
  const c = S / 2
  const ink = readable(p.colors[0], [p.colors[1], p.colors[2]])
  ctx.fillStyle = p.colors[0]
  ctx.fillRect(0, 0, S, S)
  if (art) sketch(ctx, art, c - S * 0.58, S * -0.14, S * 1.16)
  // The art thins out behind the title so it stays readable.
  ctx.save()
  ctx.translate(c, S * 0.765)
  ctx.scale(1, 0.3)
  const clear = ctx.createRadialGradient(0, 0, S * 0.1, 0, 0, S * 0.36)
  clear.addColorStop(0, p.colors[0])
  clear.addColorStop(0.55, `${p.colors[0]}e6`)
  clear.addColorStop(1, `${p.colors[0]}00`)
  ctx.fillStyle = clear
  ctx.fillRect(-S / 2, -S / 2, S, S)
  ctx.restore()

  ctx.textAlign = "center"
  ctx.fillStyle = ink
  type(ctx, 400, p.title.length > 12 ? 84 : 108, face.serif)
  ctx.fillText(p.title, c, S * 0.775, S * 0.62)
  type(ctx, 500, 25, face.sans)
  ctx.fillText(p.category, c, S * 0.82)

  type(ctx, 500, 21, face.sans)
  const rim = `Veer Parikh        ${p.tools.join("     ")}`
  let a = -Math.PI * 0.5 - (ctx.measureText(rim).width * 1.12) / 2 / (S * 0.452)
  for (const ch of rim) {
    const w = (ctx.measureText(ch).width * 1.12) / (S * 0.452)
    ctx.save()
    ctx.translate(c + Math.cos(a + w / 2) * S * 0.452, c + Math.sin(a + w / 2) * S * 0.452)
    ctx.rotate(a + w / 2 + Math.PI / 2)
    ctx.fillText(ch, 0, 0)
    ctx.restore()
    a += w
  }
}

/** Where things sit on the case's printed sheet, in pixels of a 1024 square. */
export const SHEET = { back: [0, 0, 904, 791], spine: [916, 0, 1004, 1024] } as const

export function paintSheet(ctx: Ctx, p: Project, art: Art) {
  // Back cover: what it does, listed like tracks.
  const [, , w, h] = SHEET.back
  const [paper, ink] = [p.ink, p.room]
  const light = luminance(p.room) > luminance(p.ink)
  ctx.fillStyle = light ? paper : p.room
  ctx.fillRect(0, 0, w, h)
  const on = light ? ink : p.ink
  if (art) {
    ctx.save()
    ctx.globalAlpha = 0.5
    ctx.beginPath()
    ctx.rect(w * 0.5, 0, w * 0.5, h)
    ctx.clip()
    sketch(ctx, art, w * 0.42, -h * 0.06, h * 1.12)
    ctx.restore()
    const fade = ctx.createLinearGradient(w * 0.46, 0, w * 0.86, 0)
    fade.addColorStop(0, light ? paper : p.room)
    fade.addColorStop(1, `${light ? paper : p.room}00`)
    ctx.fillStyle = fade
    ctx.fillRect(w * 0.44, 0, w * 0.44, h)
  }
  ctx.fillStyle = on
  ctx.textAlign = "left"
  type(ctx, 400, 118, face.serif)
  ctx.fillText(p.title, 58, 150, w - 116)
  type(ctx, 500, 32, face.sans)
  let y = 236
  for (const line of p.does) y = wrapText(ctx, line, 60, y, w * 0.58, 42) + 62
  type(ctx, 500, 26, face.sans)
  ctx.globalAlpha = 0.85
  ctx.fillText(p.tools.join("    "), 60, h - 56)
  ctx.globalAlpha = 1

  // Spine.
  const [x0, , x1, long] = SHEET.spine
  const band = x1 - x0
  ctx.save()
  ctx.beginPath()
  ctx.rect(x0 - 8, 0, band + 16, long)
  ctx.clip()
  ctx.fillStyle = "#101116"
  ctx.fillRect(x0 - 8, 0, band + 16, long)
  ctx.fillStyle = p.colors[0]
  ctx.fillRect(x0 - 8, 0, band + 16, long * 0.12)
  ctx.translate((x0 + x1) / 2, long * 0.16)
  ctx.rotate(Math.PI / 2)
  ctx.textBaseline = "middle"
  ctx.fillStyle = "#f3f4f7"
  type(ctx, 400, band * 0.72, face.serif)
  ctx.fillText(p.title, 0, 2, long * 0.5)
  ctx.textAlign = "right"
  ctx.fillStyle = luminance(p.colors[1]) > 0.25 ? p.colors[1] : p.colors[2]
  type(ctx, 500, band * 0.32, face.sans)
  ctx.fillText(p.kind, long * 0.79, 2)
  ctx.restore()
}

/** The page inside the lid: a screenshot, or the sleeve art where there is none. */
export function paintInsert(ctx: Ctx, p: Project, art: Art, site: Picture) {
  const { width: w, height: h } = ctx.canvas
  ctx.fillStyle = p.colors[0]
  ctx.fillRect(0, 0, w, h)
  if (site) cover(ctx, site, 0, 0, w, h, [0.5, 0])
  else if (art) {
    sketch(ctx, art, 0, (h - w) / 2, w)
    const fade = ctx.createLinearGradient(0, h * 0.55, 0, h)
    fade.addColorStop(0, `${p.colors[0]}00`)
    fade.addColorStop(0.55, p.colors[0])
    ctx.fillStyle = fade
    ctx.fillRect(0, h * 0.5, w, h * 0.5)
    ctx.fillStyle = readable(p.colors[0], [p.colors[1], p.colors[2]])
    ctx.textAlign = "left"
    type(ctx, 400, 108, face.serif)
    ctx.fillText(p.title, 56, h - 118, w - 112)
    type(ctx, 500, 34, face.sans)
    ctx.fillText(p.tools.join("    "), 60, h - 58)
  }
  ctx.strokeStyle = "rgba(255,255,255,.28)"
  ctx.lineWidth = 4
  ctx.strokeRect(2, 2, w - 4, h - 4)
}

/** Woven line pattern, like the background of a banknote. */
function rosette(ctx: Ctx, seed: number, color: string, x: number, y: number, w: number, h: number) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  const back = ctx.createLinearGradient(x, y, x + w, y + h)
  back.addColorStop(0, `${color}d0`)
  back.addColorStop(1, `${color}50`)
  ctx.fillStyle = back
  ctx.fillRect(x, y, w, h)
  ctx.translate(x + w / 2, y + h / 2)
  ctx.strokeStyle = "rgba(255,255,255,.4)"
  ctx.lineWidth = 1.4
  const petals = 5 + Math.floor(chance(seed) * 5)
  const inner = 3 + Math.floor(chance(seed + 9) * 4)
  for (let ring = 0; ring < 26; ring++) {
    const base = 24 + ring * 13
    ctx.beginPath()
    for (let i = 0; i <= 360; i++) {
      const a = (i / 360) * Math.PI * 2
      const r = base + Math.sin(a * petals + ring * 0.23) * (18 + ring * 0.9) + Math.sin(a * inner * 2 - ring * 0.4) * 9
      ctx[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r)
    }
    ctx.stroke()
  }
  ctx.restore()
}

/** Size the passes are laid out at. Smaller ones are scaled down as a whole. */
export const PASS_SHEET = [768, 1088] as const

export function paintPassFront(ctx: Ctx, role: Role, photo: Picture, seed: number) {
  const [w, h] = PASS_SHEET
  const m = 54
  ctx.fillStyle = "#1a1c23"
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = role.strap
  ctx.fillRect(0, 0, w, 14)
  ctx.textAlign = "left"
  ctx.fillStyle = "#f4f5f7"
  type(ctx, 600, 42, face.sans)
  ctx.fillText(role.org, m, 168)
  const top = 208
  const ph = (w - m * 2) / 1.53
  if (photo) cover(ctx, photo, m, top, w - m * 2, ph, role.focus)
  else rosette(ctx, seed, role.strap, m, top, w - m * 2, ph)
  ctx.fillStyle = "#fff"
  type(ctx, 560, 80, face.sans, true)
  wrapText(ctx, role.title, m - 2, top + ph + 108, w - m * 2 + 10, 80)
  const line = h - 138
  ctx.fillStyle = "#4b4f5b"
  ctx.fillRect(m, line, w - m * 2, 2)
  ctx.fillStyle = "#d9dce3"
  for (let x = m, i = 0; x < m + 230; i++) {
    const bar = 3 + Math.floor(chance(seed * 31 + i) * 4) * 2.5
    if (i % 2 === 0) ctx.fillRect(x, line + 40, bar, 50)
    x += bar
  }
  ctx.textAlign = "right"
  type(ctx, 500, 38, face.sans)
  ctx.fillText(role.when, w - m, line + 80)
}

export function paintPassBack(ctx: Ctx, role: Role, seed: number) {
  const [w, h] = PASS_SHEET
  const m = 60
  ctx.fillStyle = "#1a1c23"
  ctx.fillRect(0, 0, w, h)
  ctx.save()
  ctx.globalAlpha = 0.22
  rosette(ctx, seed, role.strap, 0, 0, w, h)
  ctx.restore()
  ctx.fillStyle = "#0b0c10"
  ctx.fillRect(0, 130, w, 118)
  ctx.textAlign = "left"
  ctx.fillStyle = "#fff"
  type(ctx, 600, 46, face.sans)
  const y = wrapText(ctx, role.title, m, 350, w - m * 2, 54)
  ctx.fillStyle = "#d5d8df"
  type(ctx, 400, 43, face.sans)
  wrapText(ctx, role.note, m, y + 84, w - m * 2, 61)
  type(ctx, 400, 29, face.sans)
  ctx.fillStyle = "#a6abb7"
  ctx.fillText("If found, please return to", m, h - 104)
  ctx.fillText(contact.email, m, h - 64)
}

/** One row per strap, each repeating seamlessly along its length. */
export function paintStraps(ctx: Ctx, roles: Role[]) {
  const { width: w, height } = ctx.canvas
  const row = height / roles.length
  roles.forEach((role, i) => {
    const y = i * row
    ctx.fillStyle = role.strap
    ctx.fillRect(0, y, w, row)
    ctx.fillStyle = "rgba(0,0,0,.13)"
    for (let x = 0; x < w; x += 8) ctx.fillRect(x, y, 4, row)
    ctx.fillStyle = "rgba(255,255,255,.55)"
    for (let x = 0; x < w; x += 16) {
      ctx.fillRect(x, y + row * 0.09, 9, 2)
      ctx.fillRect(x, y + row * 0.88, 9, 2)
    }
    ctx.fillStyle = "#fff"
    ctx.textBaseline = "middle"
    ctx.textAlign = "center"
    type(ctx, 600, row * 0.46, face.sans)
    const n = Math.max(1, Math.floor(w / (ctx.measureText(role.org).width + 70)))
    for (let k = 0; k < n; k++) ctx.fillText(role.org, ((k + 0.5) * w) / n, y + row * 0.52)
  })
}

/** One row per skill group, repeated round the ring with even gaps. The first group is the outermost. */
export function paintRings(ctx: Ctx) {
  const { width: w, height } = ctx.canvas
  const row = height / skills.length
  ctx.fillStyle = "#000"
  ctx.fillRect(0, 0, w, height)
  ctx.fillStyle = "#fff"
  ctx.textBaseline = "middle"
  ctx.textAlign = "center"
  skills.forEach(({ items }, i) => {
    const radius = ringRadius(i)
    // Rings nearer the middle are shorter, so their letters are stretched to match.
    const stretch = ringRadius(0) / radius
    const size = row * 0.62
    type(ctx, 500, size, face.sans)
    const gap = size * 1.5
    const length = items.reduce((sum, s) => sum + (ctx.measureText(s).width + gap) * stretch, 0)
    const turns = Math.max(1, Math.round(w / length))
    const fit = w / (length * turns)
    let x = 0
    for (let k = 0; k < turns; k++) {
      for (const s of items) {
        const wide = (ctx.measureText(s).width + gap) * stretch * fit
        ctx.save()
        ctx.translate(x + wide / 2, (i + 0.5) * row)
        ctx.scale(stretch * fit, 1)
        ctx.fillText(s, 0, 0)
        ctx.restore()
        x += wide
      }
    }
  })
}
/** One of the facts in the tunnel, white on black. */
export const FACT_SHEET = [1600, 672] as const
export function paintFact(ctx: Ctx, i: number) {
  const [w, h] = FACT_SHEET
  ctx.fillStyle = "#000"
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = "#fff"
  ctx.textAlign = "center"
  ctx.textBaseline = "alphabetic"
  const [big, small] = Object.values(highlights)[i]
  type(ctx, 600, 200, face.sans, true)
  const size = Math.min(200, (200 * w * 0.94) / ctx.measureText(big).width)
  type(ctx, 600, size, face.sans, true)
  ctx.fillText(big, w / 2, h * 0.5)
  type(ctx, 500, 108, face.sans, true)
  ctx.fillText(small, w / 2, h * 0.5 + 148, w * 0.94)
}
/** Middle of a skill ring as a fraction of the disc's radius. */
export const RING = { outer: 0.965, width: 0.096 }
export const ringRadius = (i: number) => RING.outer - (i + 0.5) * RING.width
