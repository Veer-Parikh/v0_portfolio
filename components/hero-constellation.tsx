"use client"

import { useEffect, useRef, useState, type CSSProperties } from "react"
import { createConstellation, type Cluster, type Constellation, type NameSample } from "@/lib/constellation"
import { profile, stack, recognition } from "@/lib/data"
import { releases } from "@/lib/discs"
import { ISTClock } from "./clock"

import Projects from "./projects"
import TraceSection from "./trace-section"
import CurrentRoleCard from "./current-role-card"
import Leadership from "./leadership"
import Toolkit from "./toolkit"
import { ArrowUpRight, ZoomOut } from "lucide-react"

const CLUSTERS: (Cluster & { id: string })[] = [
  { id: "experience", title: "Experience", items: ["MCX", "Express Rupya", "DJ Unicode"], color: "#93acff" },
  { id: "stack", title: "Tech stack", items: stack.map(g => g.group), color: "#badfff" },
  { id: "projects", title: "Projects", items: releases.map(r => r.title), color: "#d8dfff" },
  { id: "achievements", title: "Achievements", items: ["Hackniche", "Oracle Cloud", "Mentorship"], color: "#c1abff" },
]

function ClusterContent({ index }: { index: number }) {
  switch (index) {
    case 0: return <><TraceSection /><CurrentRoleCard /></>
    case 1: return <Toolkit />
    case 2: return <Projects />
    case 3: return <>
      <div className="inner honours">
        <h2>Achievements<span>.</span></h2>
        {recognition.map(r => (
          <a key={r.url} href={r.url} target="_blank" rel="noreferrer">
            <span className="meta">{r.year} / {r.kind}</span>
            <strong>{r.title}</strong>
            <span>{r.level} <ArrowUpRight size={16} /></span>
          </a>
        ))}
      </div>
      <Leadership />
    </>
  }
}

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
  const labels = useRef<(HTMLAnchorElement | null)[]>([])
  const satellites = useRef<(HTMLSpanElement | null)[]>([])
  const world = useRef<Constellation | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const [contentReady, setContentReady] = useState(false)
  const [active, setActive] = useState(-1)
  const [ready, setReady] = useState(false)
  const [live, setLive] = useState(false)

  useEffect(() => {
    if (!ready) return
    const panel = dialog.current!
    const navigate = (event?: HashChangeEvent) => {
      const hash = location.hash.slice(1)
      const id = hash === "trace" ? "experience" : hash === "community" ? "achievements" : hash
      const index = CLUSTERS.findIndex(c => c.id === id)
      if ((index >= 0 && (!section.current?.classList.contains("orbit") || (stage.current?.getBoundingClientRect().top ?? 0) < 0)) || (id === "map" && !event)) {
        const anchor = document.getElementById("map")!
        const mast = document.querySelector<HTMLElement>(".mast")!
        window.scrollTo({
          top: scrollY + anchor.getBoundingClientRect().top - mast.offsetHeight,
          behavior: "instant",
        })
      }
      world.current?.focus(index)
      if (index >= 0) {
        panel.classList.remove("leaving")
        panel.classList.toggle("entering", live)
        if (!panel.open && live) panel.style.setProperty("--reveal", "0")
        setContentReady(!live || panel.open)
        setActive(index)
        if (!panel.open) panel.showModal()
      } else if (panel.open) {
        panel.classList.add("leaving")
        if (!live || id !== "map" || !world.current?.isZoomed()) {
          panel.close()
          setActive(-1)
        }
      }
    }
    navigate()
    addEventListener("hashchange", navigate)
    return () => {
      removeEventListener("hashchange", navigate)
    }
  }, [ready, live])

  useEffect(() => {
    const panel = dialog.current!
    const adjust = (target: Element, delta: number, pinch: boolean, fresh = true) => {
      const scene = world.current
      if (!scene || !delta) return false
      const amount = Math.max(-.22, Math.min(.22, delta))
      let index = -1
      if (!panel.open) {
        const link = target.closest<HTMLAnchorElement>(".cluster-link")
        // Avoid capturing momentum from the initial name dissolve.
        if (!link || amount < 0 || (!fresh && !pinch)) return false
        index = CLUSTERS.findIndex(c => "#" + c.id === link.hash)
        if (index < 0) return false
        history.pushState(null, "", link.hash)
        panel.style.setProperty("--reveal", "0")
        panel.style.setProperty("--depth", "0")
        panel.classList.add("entering")
        panel.classList.remove("leaving")
        setContentReady(false)
        setActive(index)
        panel.showModal()
      } else if (!panel.classList.contains("entering") && !panel.classList.contains("leaving")) {
        const body = panel.querySelector(".cluster-content")!
        if (amount > 0 || (!pinch && (body.scrollTop > 0 || !fresh))) return false
      }

      const depth = scene.scrub(index, amount)
      panel.classList.toggle("leaving", depth === 0)
      panel.classList.toggle("entering", depth > 0)
      return true
    }

    let lastWheel = -Infinity
    const wheel = (event: WheelEvent) => {
      if (event.metaKey || event.altKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return
      const now = performance.now()
      const fresh = now - lastWheel > 150
      lastWheel = now
      // Trackpad pinch arrives as a Ctrl-wheel with the opposite sign.
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1
      const pixels = event.deltaY * unit
      const delta = event.ctrlKey ? -pixels / 150 : pixels / 900
      if (adjust(event.target as Element, delta, event.ctrlKey, fresh)) event.preventDefault()
    }

    let distance = 0
    let origin: Element | null = null
    const pinch = (event: TouchEvent) => {
      if (event.touches.length !== 2) {
        distance = 0
        origin = null
        return
      }
      const [a, b] = event.touches
      const span = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
      if (!distance) {
        origin = document.elementFromPoint((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2)
      } else if (origin && adjust(origin, (span - distance) / 220, true)) {
        event.preventDefault()
      }
      distance = span
    }
    window.addEventListener("wheel", wheel, { passive: false })
    const host = section.current!
    host.addEventListener("touchstart", pinch, { passive: true })
    host.addEventListener("touchmove", pinch, { passive: false })
    host.addEventListener("touchend", pinch)
    host.addEventListener("touchcancel", pinch)
    return () => {
      window.removeEventListener("wheel", wheel)
      host.removeEventListener("touchstart", pinch)
      host.removeEventListener("touchmove", pinch)
      host.removeEventListener("touchend", pinch)
      host.removeEventListener("touchcancel", pinch)
    }
  }, [])

  useEffect(() => {
    const host = section.current,
      box = stage.current,
      el = canvas.current
    if (!host || !box || !el) return
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { setReady(true); return }
    let disposed = false
    const panel = dialog.current!
    const nav = box.querySelector<HTMLElement>(".cloud-labels")!
    let lastZoom = -1
    let overscan = 0
    // Reserve title space first, then suppress satellite labels that collide
    // as the cloud rotates. Estimate monospace widths without forcing layout.
    const scene = createConstellation(el, CLUSTERS, (centres, nodes, zoom) => {
      if (zoom !== lastZoom || (panel.open && panel.classList.contains("leaving") && zoom === 0)) {
        if (lastZoom < .68 && zoom >= .68) setContentReady(true)
        lastZoom = zoom
        // Fill the space vacated by the mast without moving the sampled name.
        el.style.transform = zoom === 0 ? "" : `scale(${1 + smooth(0, .42, zoom) * overscan})`
        nav.style.setProperty("--labels", String(1 - smooth(.025, .24, zoom)))
        if (panel.open) {
          const reveal = smooth(.72, 1, zoom)
          panel.style.setProperty("--reveal", String(reveal))
          panel.style.setProperty("--depth", String(zoom))
          if (zoom === 1) panel.classList.remove("entering")
          if (zoom === 0 && panel.classList.contains("leaving")) {
            if (location.hash !== "#map") history.replaceState(null, "", "#map")
            panel.close()
            setActive(-1)
          }
        }
      }
      const occupied = centres.map(({x,y}, i) => ({
        x: x - CLUSTERS[i].title.length * 5 - 14, y, width: CLUSTERS[i].title.length * 10 + 28,
      }))
      nodes.forEach(({x, y}, i) => {
        const label = satellites.current[i]
        if (!label) return
        const width = (label.textContent?.length ?? 0) * 6 + 14
        const blocked = occupied.some(b => Math.abs(y - b.y) < 21 && x < b.x + b.width && x + width > b.x)
        label.style.opacity = blocked ? "0" : ".8"
        if (!blocked) occupied.push({x,y,width})
        label.style.transform = `translate3d(${x}px,${y}px,0) translate(7px,-50%)`
      })
      centres.forEach(({x, y}, i) => {
        const node = labels.current[i]
        if (node) node.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-50%)`
      })
    })
    if (!scene) { setReady(true); return }
    world.current = scene

    const measure = () => {
      const lines = nameLines.current.filter((l): l is HTMLSpanElement => !!l)
      if (disposed || !lines.length || !nameEm.current) return
      const r = box.getBoundingClientRect()
      overscan = 2 * parseFloat(getComputedStyle(box).top) / r.height
      scene.build(r.width, r.height, sampleName(r, lines, nameEm.current))
    }

    // Scroll through the (tall) hero dissolves the name into the cloud.
    const aside = box.querySelector<HTMLElement>(".cloud-aside")!
    const onScroll = () => {
      const r = host.getBoundingClientRect()
      const travel = Math.max(1, r.height - box.offsetHeight)
      const progress = Math.min(1, Math.max(0, box.offsetTop / travel))
      const m = smooth(0.04, 0.7, progress)
      scene.setMorph(m)
      const orbit = progress >= 0.71
      if (nav.inert === orbit) nav.inert = !orbit
      if (aside.inert !== orbit) aside.inert = orbit
      host.style.setProperty("--p", m.toFixed(3))
      host.classList.toggle("orbit", orbit)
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
      setReady(true)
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
      world.current = null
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
        <nav className="cloud-labels" aria-label="Explore clusters">
          {CLUSTERS.flatMap(c => c.items).map((item, i) => (
            <span className="vector-node" aria-hidden="true" key={item}
              ref={n => { satellites.current[i] = n }}>{item}</span>
          ))}
          {CLUSTERS.map((c, i) => (
            <a key={c.id} href={"#" + c.id} className="cluster-link" ref={n => { labels.current[i] = n }}
              style={{ "--tint": c.color } as CSSProperties}>
              <span>{c.title}<ArrowUpRight size={13} /></span>
            </a>
          ))}
        </nav>
        <div className="inner cloud-inner">
          <div className="hero-meta meta">
            <span>
              <i className="pip" /> FIG. 01 — EMBEDDING SPACE
            </span>
            <span className="hero-meta-mid">
              VECTOR SPACE · 04 CLUSTERS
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
                <a href="#map" className="primary-link">
                  Explore work <span>↓</span>
                </a>
                <a className="quiet-link" href={profile.resume} target="_blank" rel="noreferrer">
                  Résumé <span>↗</span>
                </a>
              </div>
            </div>
          </div>

          <p className="cloud-caption">
            <span>Explore the clusters.</span>
            <small><span className="cloud-drag">Drag to orbit · Scroll to zoom · Click to open</span><span className="touch-hint">Pinch to zoom · Tap to open</span></small>
          </p>

          <div className="hero-foot">
            <a href="#map" className="dissolve-link">
              <i className="scroll-line" /> SCROLL TO DISSOLVE
            </a>
            <span className="hero-hint">MOVE YOUR CURSOR THROUGH THE NAME</span>
            <span className="time">
              <i /> INDIA <b>/</b> <ISTClock />
            </span>
          </div>
        </div>
      </div>
      <div id="map" />
      <dialog className="cluster-panel" ref={dialog} aria-label={CLUSTERS[active]?.title}
        onCancel={event => { event.preventDefault(); location.hash = "map" }}>
        <div className="cluster-bar inner">
          <a href="#map"><ZoomOut size={18} /> Zoom out</a>
          {active >= 0 && <span className="meta">0{active + 1} / {CLUSTERS[active].title}</span>}
        </div>
        <div className="zoom-depth" aria-hidden="true" />
        <div key={active} className="cluster-content" tabIndex={0}>
          {contentReady && <ClusterContent index={active} />}
        </div>
      </dialog>
    </section>
  )
}
