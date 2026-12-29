import * as THREE from "three"
import type { Faces, Order, Printed } from "./press"

/*
 * The printed artwork on every object. It is painted in a worker, most urgent first, and each
 * piece has one shared uniform so materials can be made before their pictures exist.
 */

const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1)
blank.needsUpdate = true

export class Prints {
  private slots = new Map<string, THREE.IUniform<THREE.Texture>>()
  private queue: Printed[] = []
  private worker: Worker | null = null
  private stopped = false
  private waiting: (() => void) | null = null
  private wanted = Infinity
  private had = 0

  constructor(private renderer: THREE.WebGLRenderer) {}

  of(name: string) {
    let slot = this.slots.get(name)
    if (!slot) this.slots.set(name, (slot = { value: blank }))
    return slot
  }

  /** Begin painting. `wake` is called whenever something is ready to go up. */
  start(order: Omit<Order, "faces">, wake: () => void) {
    const receive = (p: Printed) => {
      if (this.stopped) return p.bitmap.close()
      this.queue.push(p)
      this.had++
      if (this.had >= this.wanted) this.waiting?.()
      wake()
    }
    const here = async () => {
      this.worker?.terminate()
      this.worker = null
      const { face, printAll } = await import("./press")
      const root = getComputedStyle(document.documentElement)
      face.sans = root.getPropertyValue("--sans").trim() || face.sans
      face.serif = root.getPropertyValue("--serif").trim() || face.serif
      await Promise.all([`500 40px ${face.sans}`, `400 40px ${face.serif}`].map((f) => document.fonts.load(f).catch(() => [])))
      this.had = 0
      await printAll(order, receive, () => this.stopped)
    }
    const faces = typeof OffscreenCanvas === "undefined" ? null : findFaces()
    if (!faces) return void here()
    try {
      const worker = (this.worker = new Worker(new URL("./press.worker.ts", import.meta.url), { type: "module" }))
      worker.onmessage = ({ data }: MessageEvent<Printed | "done" | "failed">) => {
        if (data === "failed") here()
        else if (data === "done") {
          worker.terminate()
          this.worker = null
        } else receive(data)
      }
      worker.onerror = () => here()
      worker.postMessage({ ...order, faces } satisfies Order)
    } catch {
      here()
    }
  }

  /** Resolves once the first `count` pieces have been painted. */
  first(count: number) {
    this.wanted = count
    return new Promise<void>((done) => {
      this.waiting = done
      if (this.had >= count) done()
    })
  }

  /** Send the next finished piece to the graphics card. Returns whether there are more. */
  upload() {
    const next = this.queue.shift()
    if (!next) return false
    const { name, bitmap } = next
    const t = new THREE.Texture(bitmap as unknown as HTMLImageElement)
    t.flipY = false
    t.anisotropy = 8
    if (name === "rings" || name === "woven" || name.startsWith("fact/")) t.format = THREE.RedFormat
    else t.colorSpace = THREE.SRGBColorSpace
    if (name === "rings" || name === "woven") t.wrapS = THREE.RepeatWrapping
    t.needsUpdate = true
    this.renderer.initTexture(t)
    bitmap.close()
    const slot = this.of(name)
    if (slot.value !== blank) slot.value.dispose()
    slot.value = t
    return this.queue.length > 0
  }

  dispose() {
    this.stopped = true
    this.worker?.terminate()
    for (const { bitmap } of this.queue) bitmap.close()
    for (const { value } of this.slots.values()) if (value !== blank) value.dispose()
  }
}

/** Files behind the page's two typefaces, read from its stylesheet so they are not fetched twice. */
function findFaces(): Faces | null {
  const root = getComputedStyle(document.documentElement)
  const plain = (family: string) => family.split(",")[0].replace(/["']/g, "").trim()
  const find = (variable: string) => {
    const family = plain(root.getPropertyValue(variable))
    for (const sheet of document.styleSheets) {
      let rules: CSSRuleList
      try {
        rules = sheet.cssRules
      } catch {
        continue // A browser extension's stylesheet, closed to scripts.
      }
      for (const rule of rules) {
        if (!(rule instanceof CSSFontFaceRule) || plain(rule.style.getPropertyValue("font-family")) !== family) continue
        const file = rule.style.getPropertyValue("src").match(/url\(\s*["']?([^"')]+)/)?.[1]
        if (!file) continue
        const src = `url(${new URL(file, sheet.href ?? location.href)})`
        return { src, weight: rule.style.getPropertyValue("font-weight") || "400", stretch: rule.style.getPropertyValue("font-stretch") || "normal" }
      }
    }
    return null
  }
  const sans = find("--sans")
  const serif = find("--serif")
  return sans && serif ? { sans, serif } : null
}
