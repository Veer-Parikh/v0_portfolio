"use client"

import { useEffect, useRef, useState } from "react"
import { createHeroField, type HeroField, type LineLayout } from "@/lib/hero-field"
import { nameGlyphs } from "@/lib/glyphs"
import { profile } from "@/lib/data"
import { ISTClock } from "./clock"

// Instrument Serif line metrics (hhea), used to find each line's baseline in its box.
const ASC = nameGlyphs.metrics.ascender / 1000
const DESC = -nameGlyphs.metrics.descender / 1000
const GUIDES = [
  { label: "CAP HEIGHT", value: nameGlyphs.metrics.cap },
  { label: "X-HEIGHT", value: nameGlyphs.metrics.x },
  { label: "BASELINE", value: 0 },
]

type Guide = { y: number; label: string; value: number }

export default function Hero() {
  const section = useRef<HTMLElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const lines = useRef<(HTMLSpanElement | null)[]>([])
  const lensEl = useRef<HTMLDivElement>(null)
  const lensText = useRef<HTMLSpanElement>(null)
  const [ready, setReady] = useState(false)
  const [guides, setGuides] = useState<Guide[]>([])

  useEffect(() => {
    const host = section.current,
      el = canvas.current
    if (!host || !el || matchMedia("(prefers-reduced-motion: reduce)").matches) return
    let field: HeroField | null = null
    let disposed = false
    const readout: Parameters<typeof createHeroField>[1] = (x, y, strength, units, radius) => {
      const ring = lensEl.current
      if (!ring) return
      ring.style.transform = `translate3d(${x}px, ${y}px, 0)`
      ring.style.opacity = "" + Math.min(1, strength * 1.2)
      ring.style.setProperty("--r", radius * 0.78 + "px")
      if (lensText.current && units)
        lensText.current.textContent = `x ${Math.round(units[0])}  y ${Math.round(units[1])}`
    }
    field = createHeroField(el, readout)
    if (!field) return

    const measure = () => {
      if (disposed || !field) return
      const box = el.getBoundingClientRect()
      const layout: LineLayout[] = []
      for (const span of lines.current) {
        if (!span) continue
        const r = span.getBoundingClientRect()
        const size = parseFloat(getComputedStyle(span).fontSize)
        // Baseline: centre the font's content area (ascender + descender) in the line box.
        const baseline = r.top - box.top + (r.height - (ASC + DESC) * size) / 2 + ASC * size
        layout.push({ x: r.left - box.left, baseline, size })
      }
      field.resize(box.width, box.height, layout)
      setGuides(
        layout.flatMap((l, i) =>
          GUIDES.filter((g) => i === 0 || g.value === 0).map((g) => ({
            y: l.baseline - (g.value * l.size) / 1000,
            label: i ? "BASELINE 2" : g.label,
            value: g.value,
          })),
        ),
      )
    }

    let resizeTimer = 0
    const ro = new ResizeObserver(() => {
      clearTimeout(resizeTimer)
      resizeTimer = window.setTimeout(measure, 120)
    })
    const io = new IntersectionObserver((es) => field?.setVisible(es[es.length - 1].isIntersecting))
    const begin = () => field?.start()
    document.fonts.ready.then(() => {
      if (disposed) return
      measure()
      ro.observe(host)
      io.observe(host)
      setReady(true)
      if ((window as unknown as { __introDone?: boolean }).__introDone) begin()
      else addEventListener("intro:done", begin, { once: true })
    })

    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      field?.pointer(e.clientX - r.left, e.clientY - r.top, true)
    }
    const leave = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      field?.pointer(e.clientX - r.left, e.clientY - r.top, false)
    }
    host.addEventListener("pointermove", move)
    host.addEventListener("pointerdown", move)
    host.addEventListener("pointerleave", leave)
    return () => {
      disposed = true
      clearTimeout(resizeTimer)
      ro.disconnect()
      io.disconnect()
      removeEventListener("intro:done", begin)
      host.removeEventListener("pointermove", move)
      host.removeEventListener("pointerdown", move)
      host.removeEventListener("pointerleave", leave)
      field?.dispose()
    }
  }, [])

  return (
    <section ref={section} className={"intro specimen-hero" + (ready ? " field-ready" : "")} id="top" aria-labelledby="name">
      <canvas ref={canvas} className="field-canvas" aria-hidden="true" />
      <div className="field-guides" aria-hidden="true">
        {guides.map((g, i) => (
          <div key={i} className="field-guide" style={{ top: g.y }}>
            <span>{g.label}</span>
            <b>{g.value}</b>
          </div>
        ))}
      </div>
      <div className="field-lens" ref={lensEl} aria-hidden="true">
        <i />
        <span ref={lensText}>x 0 y 0</span>
      </div>
      <div className="inner hero-inner">
        <div className="hero-meta meta">
          <span>
            <i className="pip" /> FIG. 01 — VECTOR SPECIMEN
          </span>
          <span className="hero-meta-mid">INSTRUMENT SERIF · 2 LINES · BEZIER</span>
          <span>PORTFOLIO / 2026</span>
        </div>
        <div className="hero-stage">
          <h1 id="name" className="hero-name">
            <span ref={(n) => void (lines.current[0] = n)}>Veer</span>
            <span ref={(n) => void (lines.current[1] = n)}>
              Parikh<em>.</em>
            </span>
          </h1>
          <div className="hero-aside">
            <p className="occupation">Backend &amp; AI engineer.</p>
            <p className="bio">
              I build APIs, data systems and applied AI. Currently on the AI team at MCX.
            </p>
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
        <div className="hero-foot">
          <a href="#projects">
            <i className="scroll-line" /> SCROLL TO EXPLORE
          </a>
          <span className="hero-hint">MOVE YOUR CURSOR OVER THE LETTERFORMS</span>
          <span className="time">
            <i /> INDIA <b>/</b> <ISTClock />
          </span>
        </div>
      </div>
    </section>
  )
}
