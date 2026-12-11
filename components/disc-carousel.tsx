"use client"

import { useEffect, useRef, useState, type CSSProperties } from "react"
import { createDiscScene, LAYOUTS, type DiscScene, type Layout } from "@/lib/disc-scene"
import { releases } from "@/lib/discs"

const pad = (n: number) => String(n + 1).padStart(2, "0")

function Notes({ index }: { index: number }) {
  const p = releases[index]
  return (
    <div className="release-notes">
      <p>{p.summary}</p>
      <div className="tools">
        {p.tools.map((t) => (
          <span key={t}>{t}</span>
        ))}
      </div>
      {p.url && (
        <a className="underlink" href={p.url} target="_blank" rel="noreferrer">
          {p.linkLabel || "View source"} ↗
        </a>
      )}
    </div>
  )
}

export default function DiscCarousel() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const room = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)
  const scene = useRef<DiscScene | null>(null)
  const [layout, setLayout] = useState<Layout>("shelf")
  const [center, setCenter] = useState(Math.floor(releases.length / 2))
  const [hover, setHover] = useState<number | null>(null)
  const [focus, setFocus] = useState<number | null>(null)
  const [view, setView] = useState<"stage" | "index">("stage")
  const [fallback, setFallback] = useState(false)

  // Build the scene only after the intro and once the collection approaches the
  // viewport, so shader compilation and label painting never stall the loader.
  useEffect(() => {
    const el = room.current
    if (!el || near) return
    let io: IntersectionObserver | undefined
    const watch = () => {
      io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setNear(true), {
        rootMargin: "50% 0px",
      })
      io.observe(el)
    }
    const w = window as unknown as { __introDone?: boolean }
    if (w.__introDone || !document.documentElement.classList.contains("intro-running")) watch()
    else window.addEventListener("intro:done", watch, { once: true })
    return () => {
      window.removeEventListener("intro:done", watch)
      io?.disconnect()
    }
  }, [near])

  useEffect(() => {
    const el = canvas.current
    if (view !== "stage" || !el || !near) return
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setFallback(true)
      return
    }
    const s = createDiscScene(el, { onHover: setHover, onCenter: setCenter, onFocus: setFocus })
    if (!s) {
      setFallback(true)
      return
    }
    scene.current = s
    setLayout("shelf")
    setFocus(null)
    const ro = new ResizeObserver(() => s.resize())
    const io = new IntersectionObserver((es) => s.setVisible(es[es.length - 1].isIntersecting), { rootMargin: "120px" })
    ro.observe(el)
    io.observe(el)
    const lost = () => setFallback(true)
    el.addEventListener("webglcontextlost", lost)
    return () => {
      ro.disconnect()
      io.disconnect()
      el.removeEventListener("webglcontextlost", lost)
      s.dispose()
      scene.current = null
    }
  }, [view, near])

  const choose = (l: Layout) => {
    setLayout(l)
    scene.current?.setLayout(l)
  }
  const shown = focus ?? hover ?? center
  const list = fallback || view === "index"

  return (
    <div className="cd-room" ref={room} data-view={list ? "index" : "stage"}>
      <div className="cd-heading inner">
        <div className="section-meta">
          <span className="meta">
            <i className="pip" />
            01 / SELECTED WORK
          </span>
          <span className="meta">VOL. 01–{pad(releases.length - 1)}</span>
        </div>
        <div className="rack-heading">
          <h2>
            Disc collection<span>.</span>
          </h2>
          {!fallback && (
            <div className="view-switch" aria-label="Project display">
              <button aria-pressed={!list} onClick={() => setView("stage")}>
                Collection
              </button>
              <button aria-pressed={list} onClick={() => setView("index")}>
                Index
              </button>
            </div>
          )}
        </div>
      </div>

      {list ? (
        <div className="record-list inner">
          {releases.map((p, i) => (
            <details key={p.title}>
              <summary>
                <span className="meta">{pad(i)}</span>
                <span>{p.title}</span>
                <small>{p.category}</small>
                <b>+</b>
              </summary>
              <Notes index={i} />
            </details>
          ))}
        </div>
      ) : (
        <div className="cd-stage" data-focus={focus !== null}>
          <canvas
            ref={canvas}
            className="cd-canvas"
            tabIndex={0}
            role="region"
            aria-label="Project disc collection. Use left and right arrows to browse, Enter to open a case, Escape to close it."
            onKeyDown={(e) => {
              const s = scene.current
              if (!s) return
              const keys: Record<string, () => void> = {
                ArrowRight: () => s.next(),
                ArrowLeft: () => s.previous(),
                Enter: () => (focus === null ? s.focusCenter() : s.unfocus()),
                " ": () => (focus === null ? s.focusCenter() : s.unfocus()),
                Escape: () => s.unfocus(),
                "1": () => choose("skewed"),
                "2": () => choose("wave"),
                "3": () => choose("shelf"),
                "4": () => choose("arc"),
              }
              if (keys[e.key]) {
                e.preventDefault()
                keys[e.key]()
              }
            }}
          />

          <div className="cd-caption" aria-live="polite">
            <span className="meta">
              DISC {pad(shown)} / {pad(releases.length - 1)}
            </span>
            <h3 key={shown}>{releases[shown].title}</h3>
            <p>{releases[shown].category}</p>
          </div>

          <p className="cd-help meta">
            {focus === null ? "DRAG TO BROWSE · CLICK A CASE TO OPEN" : "DRAG TO TURN THE CASE"}
          </p>

          {focus !== null && (
            <aside className="cd-notes" key={focus}>
              <span className="meta">LINER NOTES · VP-{pad(focus)}</span>
              <h3>{releases[focus].title}</h3>
              <Notes index={focus} />
            </aside>
          )}

          <div className="cd-toolbar">
            {focus === null ? (
              <div
                className="cd-modes"
                role="radiogroup"
                aria-label="Arrangement"
                style={{ "--at": LAYOUTS.indexOf(layout) } as CSSProperties}
              >
                <i aria-hidden="true" />
                {LAYOUTS.map((l) => (
                  <button key={l} role="radio" aria-checked={layout === l} onClick={() => choose(l)}>
                    {l[0].toUpperCase() + l.slice(1)}
                  </button>
                ))}
              </div>
            ) : (
              <button className="cd-back" onClick={() => scene.current?.unfocus()}>
                <span aria-hidden="true">←</span> Back
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
