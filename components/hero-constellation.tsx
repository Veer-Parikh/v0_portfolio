"use client"

import { useEffect, useRef, useState, type CSSProperties } from "react"
import { createConstellation, type Cluster, type Constellation, type NameSample } from "@/lib/constellation"
import { profile, stack } from "@/lib/data"
import { releases } from "@/lib/discs"
import { ISTClock } from "./clock"

const group = (name: string) => stack.find((g) => g.group === name)?.items ?? []

// The embedding space: what the name is made of. Items become labelled nodes.
const CLUSTERS: Cluster[] = [
  { title: "AI & ML", items: group("AI & ML"), color: "#7590ff", accent: true },
  { title: "Backend", items: group("Backend"), color: "#dfe5f5" },
  { title: "Data", items: [...group("Databases").slice(0, 4), "Pandas", "Selenium"], color: "#9eaedb" },
  { title: "Projects", items: releases.map((r) => r.title), color: "#c3cdff" },
  { title: "Frontend", items: group("Frontend").slice(0, 4), color: "#8a93ad" },
  { title: "Community", items: ["DJ Unicode", "8 mentees", "Hackniche · 2nd", "DJSCE ACM", "OCI Professional"], color: "#aab4d4" },
]
const ITEMS = CLUSTERS.flatMap((c, ci) => c.items.map((label) => ({ label, ci })))

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/**
 * Rasterise the name exactly where the <h1> renders it and sample its filled pixels.
 * Each line (one on desktop, two on phones) carries a zero-height probe sitting on its baseline.
 */
function sampleName(box: DOMRect, lines: HTMLElement[], em: HTMLElement): NameSample[] {
  const w = Math.ceil(box.width),
    h = Math.ceil(box.height)
  const c = document.createElement("canvas")
  c.width = w
  c.height = h
  const ctx = c.getContext("2d", { willReadFrequently: true })
  if (!ctx) return []
  ctx.fillStyle = "#fff"
  ctx.textBaseline = "alphabetic"
  for (const line of lines) {
    const probe = line.querySelector(".cloud-baseline")
    if (!probe) continue
    const cs = getComputedStyle(line)
    ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
    ;(ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = cs.letterSpacing
    const baseline = probe.getBoundingClientRect().top - box.top
    ctx.fillText((line.textContent ?? "").trim(), line.getBoundingClientRect().left - box.left, baseline)
  }
  const er = em.getBoundingClientRect()
  const emLeft = er.left - box.left - 2,
    emTop = er.top - box.top
  const data = ctx.getImageData(0, 0, w, h).data
  const out: NameSample[] = []
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (data[(y * w + x) * 4 + 3] > 140)
        out.push({ x: x + Math.random(), y: y + Math.random(), accent: x >= emLeft && y >= emTop })
  return out
}

export default function HeroConstellation() {
  const section = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const nameLines = useRef<(HTMLSpanElement | null)[]>([])
  const nameEm = useRef<HTMLElement>(null)
  const itemEls = useRef<(HTMLSpanElement | null)[]>([])
  const [live, setLive] = useState(false)

  useEffect(() => {
    const host = section.current,
      box = stage.current,
      el = canvas.current
    if (!host || !box || !el || matchMedia("(prefers-reduced-motion: reduce)").matches) return
    let disposed = false
    let labelAlpha = 0
    const place = (els: (HTMLSpanElement | null)[], pts: { x: number; y: number; z: number }[], base: number) => {
      pts.forEach((p, i) => {
        const node = els[i]
        if (!node) return
        node.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`
        node.style.opacity = "" + labelAlpha * Math.min(1, Math.max(base, 0.82 + p.z / 1100))
      })
    }
    // Clusters stay unnamed: only the individual nodes carry labels.
    const scene: Constellation | null = createConstellation(el, CLUSTERS, (_, items) => place(itemEls.current, items, 0.12))
    if (!scene) return

    const measure = () => {
      const lines = nameLines.current.filter((l): l is HTMLSpanElement => !!l)
      if (disposed || !lines.length || !nameEm.current) return
      const r = box.getBoundingClientRect()
      scene.build(r.width, r.height, sampleName(r, lines, nameEm.current))
    }

    // Scroll through the (tall) hero dissolves the name into the cloud.
    let progress = 0
    const onScroll = () => {
      const r = host.getBoundingClientRect()
      const travel = Math.max(1, r.height - box.offsetHeight)
      progress = Math.min(1, Math.max(0, -r.top / travel))
      const m = smooth(0.04, 0.8, progress)
      scene.setMorph(m)
      labelAlpha = smooth(0.36, 0.68, progress)
      host.style.setProperty("--p", m.toFixed(3))
      host.classList.toggle("orbit", m > 0.6)
    }

    let resizeTimer = 0
    const ro = new ResizeObserver(() => {
      clearTimeout(resizeTimer)
      resizeTimer = window.setTimeout(() => {
        measure()
        onScroll()
      }, 120)
    })
    const io = new IntersectionObserver((es) => scene.setVisible(es[es.length - 1].isIntersecting))
    const begin = () => scene.start()

    document.fonts.load("600 100px Geist").then(() => {
      if (disposed) return
      setLive(true)
      // Layout switches to the tall, sticky version once live: measure after it applies.
      requestAnimationFrame(() => {
        if (disposed) return
        measure()
        onScroll()
        ro.observe(box)
        io.observe(host)
        if ((window as unknown as { __introDone?: boolean }).__introDone) begin()
        else addEventListener("intro:done", begin, { once: true })
      })
    })

    const local = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      return [e.clientX - r.left, e.clientY - r.top] as const
    }
    let dragging: { x: number; y: number } | null = null
    const move = (e: PointerEvent) => {
      const [x, y] = local(e)
      scene.pointer(x, y, e.pointerType === "mouse")
      if (dragging) {
        scene.drag(e.clientX - dragging.x, e.clientY - dragging.y)
        dragging = { x: e.clientX, y: e.clientY }
      }
    }
    const down = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || !host.classList.contains("orbit") || (e.target as Element).closest("a")) return
      dragging = { x: e.clientX, y: e.clientY }
      host.classList.add("dragging")
    }
    const up = () => {
      dragging = null
      host.classList.remove("dragging")
    }
    const leave = (e: PointerEvent) => {
      const [x, y] = local(e)
      scene.pointer(x, y, false)
    }
    host.addEventListener("pointermove", move)
    host.addEventListener("pointerdown", down)
    host.addEventListener("pointerleave", leave)
    addEventListener("pointerup", up)
    addEventListener("scroll", onScroll, { passive: true })

    return () => {
      disposed = true
      clearTimeout(resizeTimer)
      ro.disconnect()
      io.disconnect()
      removeEventListener("intro:done", begin)
      removeEventListener("pointerup", up)
      removeEventListener("scroll", onScroll)
      host.removeEventListener("pointermove", move)
      host.removeEventListener("pointerdown", down)
      host.removeEventListener("pointerleave", leave)
      scene.dispose()
    }
  }, [])

  return (
    <section
      ref={section}
      className={"intro cloud-hero" + (live ? " live" : "")}
      id="top"
      aria-labelledby="name"
      style={{ "--p": 0 } as CSSProperties}
    >
      <div className="cloud-stage" ref={stage}>
        <canvas ref={canvas} className="cloud-canvas" aria-hidden="true" />
        <div className="cloud-labels" aria-hidden="true">
          {ITEMS.map((it, i) => (
            <span key={it.label} className="cloud-item" ref={(n) => void (itemEls.current[i] = n)}>
              {it.label}
            </span>
          ))}
        </div>

        <div className="inner cloud-inner">
          <div className="hero-meta meta">
            <span>
              <i className="pip" /> FIG. 01 — EMBEDDING SPACE
            </span>
            <span className="hero-meta-mid">
              VECTOR SPACE · {ITEMS.length} LABELLED NODES
            </span>
            <span>PORTFOLIO / 2026</span>
          </div>

          <div className="cloud-body">
            <h1 id="name" className="cloud-name">
              <span ref={(n) => void (nameLines.current[0] = n)}>
                Veer
                <i className="cloud-baseline" aria-hidden="true" />
              </span>{" "}
              <span ref={(n) => void (nameLines.current[1] = n)}>
                Parikh<em ref={nameEm}>.</em>
                <i className="cloud-baseline" aria-hidden="true" />
              </span>
            </h1>
            <div className="cloud-aside">
              <p className="occupation">Backend &amp; AI engineer.</p>
              <p className="bio">I build APIs, data systems and applied AI. Currently on the AI team at MCX.</p>
              <div className="hero-links">
                <a href="#projects" className="primary-link">
                  Explore work <span>↓</span>
                </a>
                <a className="quiet-link" href={profile.resume} target="_blank" rel="noreferrer">
                  Résumé <span>↗</span>
                </a>
              </div>
            </div>
          </div>

          <p className="cloud-caption" aria-hidden="true">
            <span>The same points, rearranged by meaning.</span>
            <small>
              <i className="cloud-drag">DRAG TO ORBIT · </i>KEEP SCROLLING FOR THE WORK ↓
            </small>
          </p>

          <div className="hero-foot">
            <a href="#projects">
              <i className="scroll-line" /> SCROLL TO DISSOLVE
            </a>
            <span className="hero-hint">MOVE YOUR CURSOR THROUGH THE NAME</span>
            <span className="time">
              <i /> INDIA <b>/</b> <ISTClock />
            </span>
          </div>
        </div>
      </div>
    </section>
  )
}
