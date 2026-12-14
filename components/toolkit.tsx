"use client"

import { useEffect, useRef, useState } from "react"
import { stack } from "@/lib/data"
import { TechIcon } from "./tech-icons"

const number = (index: number) => String(index + 1).padStart(2, "0")

export default function Toolkit() {
  const track = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(0)

  const canvas = useRef<HTMLCanvasElement>(null)
  const current = useRef(0)
  const scene = useRef<{ refresh(): void; dispose(): void } | undefined>(undefined)
  const [available, setAvailable] = useState(false)
  useEffect(() => {
    const el = canvas.current
    if (!el) return
    let disposed = false
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      import("@/lib/tool-chest").then(({buildToolChest}) => {
        if (disposed) return
        scene.current = buildToolChest(el, () => current.current)
        setAvailable(Boolean(scene.current))
      })
    }, {rootMargin:"350px"})
    observer.observe(el)
    return () => { disposed = true; observer.disconnect(); scene.current?.dispose(); scene.current = undefined }
  }, [])
  useEffect(() => { current.current = active; scene.current?.refresh() }, [active])

  function viewport() {
    return track.current?.closest<HTMLElement>(".cluster-content")
  }

  function limits() {
    const rail = track.current
    const panel = stage.current
    if (!rail || !panel) return null
    const top = parseFloat(getComputedStyle(panel).top) || 0
    const container = viewport()
    const scroll = container?.scrollTop ?? window.scrollY
    const offset = rail.getBoundingClientRect().top - (container?.getBoundingClientRect().top ?? 0)
    return { start: offset + scroll - top, scroll, travel: rail.offsetHeight - panel.offsetHeight }
  }

  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)")
    let frame = 0
    function update() {
      frame = 0
      const range = limits()
      if (!range || range.travel <= 0 || motion.matches) return
      const progress = Math.min(1, Math.max(0, (range.scroll - range.start) / range.travel))
      setActive(Math.min(stack.length - 1, Math.floor(progress * stack.length)))
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(update)
    }
    const observer = new ResizeObserver(schedule)
    if (stage.current) observer.observe(stage.current)
    const root = viewport() ?? window
    root.addEventListener("scroll", schedule, { passive: true })
    window.addEventListener("resize", schedule)
    motion.addEventListener("change", schedule)
    schedule()
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      root.removeEventListener("scroll", schedule)
      window.removeEventListener("resize", schedule)
      motion.removeEventListener("change", schedule)
    }
  }, [])

  function select(index: number) {
    setActive(index)
    const range = limits()
    if (range && range.travel > 0 && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const root = viewport() ?? window
      root.scrollTo({ top: range.start + range.travel * (index + 0.5) / stack.length, behavior: "instant" })
    }
  }

  return (
    <section className="toolkit inner" id="stack" aria-labelledby="toolkit-title">
      <div className="section-meta">
        <span className="meta"><i className="pip" />02 / TOOLKIT</span>
        <span className="meta">{stack.reduce((sum, g) => sum + g.items.length, 0)} TOOLS</span>
      </div>
      <h2 id="toolkit-title">Engineering toolkit<span>.</span></h2>
      <div className="chest-track" ref={track}>
        <div className="chest-stage" ref={stage}>
          <div className="chest-readout">
            <span className="chest-index">Drawer {number(active)} / {number(stack.length - 1)}</span>
            <h3 key={active}>{stack[active].group}</h3>
            <div className="chest-selectors" aria-label="Select drawer">
              {stack.map(({group},index) => <button key={group} type="button" aria-label={group} title={group} aria-pressed={index === active} onClick={()=>select(index)}>{number(index)}</button>)}
            </div>
            <ul className="chest-inventory">
              {stack[active].items.map(name=><li key={name}><TechIcon name={name} />{name}</li>)}
            </ul>
          </div>
          <div className="chest-space">
            <canvas ref={canvas} className="chest-model" aria-label="Three-dimensional mechanic’s chest" />
            {available && <p>Drag to turn · Scroll to open drawers</p>}
          </div>
        </div>
      </div>
    </section>
  )
}
