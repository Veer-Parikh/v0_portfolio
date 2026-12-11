"use client"

import { useEffect, useRef, useState, type CSSProperties } from "react"
import { profile } from "@/lib/data"

const T0 = 2022.45
const T1 = 2027.05
const NOW = 2026.95
const pct = (y: number) => ((y - T0) / (T1 - T0)) * 100

type Span = {
  id: string
  svc: string
  op: string
  start: number
  end: number
  depth: number
  took: string
  marks?: number[] // phase boundaries inside the bar
  open?: boolean // still running
  point?: boolean // instant event
  attrs: [string, string][]
}

const SPANS: Span[] = [
  {
    id: "root",
    svc: "request",
    op: "GET /veer-parikh",
    start: 2022.6,
    end: NOW,
    depth: 0,
    took: "4.3 yrs",
    attrs: [
      ["host", "mumbai.in"],
      ["status", "in flight"],
      ["focus", "backend · ai · systems"],
    ],
  },
  {
    id: "djsce",
    svc: "djsce",
    op: "btech.computer-science",
    start: 2022.6,
    end: 2026.4,
    depth: 1,
    took: "2022–26",
    attrs: [
      ["cgpa", "9.08"],
      ["result", "graduated"],
    ],
  },
  {
    id: "unicode",
    svc: "dj-unicode",
    op: "node.mentee→mentor→head",
    start: 2023.45,
    end: 2026.4,
    depth: 2,
    took: "2023–26",
    marks: [2024.45, 2025.45],
    attrs: [
      ["juniors_mentored", "8"],
      ["final_role", "outhouse & deployments head"],
    ],
  },
  {
    id: "rupya",
    svc: "express-rupya",
    op: "scrape.pipelines",
    start: 2024.45,
    end: 2025.3,
    depth: 2,
    took: "10 mo",
    attrs: [
      ["stack", "selenium · bs4 · react · express"],
      ["shipped", "attendance portal"],
    ],
  },
  {
    id: "branding",
    svc: "branding-catalyst",
    op: "api.backend",
    start: 2024.6,
    end: 2024.83,
    depth: 2,
    took: "3 mo",
    attrs: [
      ["stack", "node · express · sql"],
      ["owned", "2 production backends"],
    ],
  },
  {
    id: "hackniche",
    svc: "hackniche-3.0",
    op: "ims.ship",
    start: 2025.12,
    end: 2025.12,
    depth: 2,
    took: "2nd / 40",
    point: true,
    attrs: [
      ["result", "runner-up · web/app"],
      ["built", "ai inventory system"],
    ],
  },
  {
    id: "mcx",
    svc: "mcx",
    op: "ai.get",
    start: 2026.5,
    end: NOW,
    depth: 1,
    took: "streaming",
    open: true,
    attrs: [
      ["role", "graduate engineer trainee — ai"],
      ["org", "multi commodity exchange of india"],
      ["status", "running"],
    ],
  },
]

const TICKS = [2023, 2024, 2025, 2026]
const PATH = "/veer-parikh HTTP/2"
const LATENCY = 1284 // ms shown when the response lands

// Playback beats (0..1). Rows: ROW_START + i * ROW_GAP, each over ROW_LEN.
const REQUEST = "GET " + PATH
const PLAYBACK_MS = 4600
const TYPE = [0.04, 0.42] as const
const SENT = 0.46
const ROW_START = 0.47
const ROW_GAP = 0.046
const ROW_LEN = 0.085
const DONE = 0.84

const BODY: [string, string][] = [
  ["name", profile.name],
  ["role", "Graduate Engineer Trainee — AI"],
  ["org", "MCX"],
  ["status", "shipping"],
]

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))

export default function TraceSection() {
  const scroller = useRef<HTMLDivElement>(null)
  const method = useRef<HTMLSpanElement>(null)
  const typed = useRef<HTMLSpanElement>(null)
  const pill = useRef<HTMLSpanElement>(null)
  const latency = useRef<HTMLSpanElement>(null)
  const [active, setActive] = useState("mcx")
  const span = SPANS.find((s) => s.id === active) ?? SPANS[SPANS.length - 1]

  useEffect(() => {
    const host = scroller.current
    if (!host || !("IntersectionObserver" in window)) return
    const motion = matchMedia("(prefers-reduced-motion: reduce)")
    if (motion.matches) return
    let raf = 0
    let state = ""
    const render = (p: number) => {
      host.style.setProperty("--p", p.toFixed(4))

      const n = Math.floor(REQUEST.length * clamp01((p - TYPE[0]) / (TYPE[1] - TYPE[0])))
      const verb = REQUEST.slice(0, Math.min(n, 3))
      const path = REQUEST.slice(4, Math.max(4, n))
      if (method.current && method.current.textContent !== verb) method.current.textContent = verb
      if (typed.current && typed.current.textContent !== path) typed.current.textContent = path
      const next = p >= DONE ? "ok" : p >= SENT ? "pending" : "idle"
      if (next !== state && pill.current) {
        state = next
        host.dataset.state = next
        pill.current.textContent = next === "ok" ? "200 OK" : next === "pending" ? "PENDING" : "READY"
      }
      if (latency.current)
        latency.current.textContent =
          p < SENT ? "— ms" : Math.round(LATENCY * clamp01((p - SENT) / (DONE - SENT))).toLocaleString("en-IN") + " ms"
    }
    render(0)
    const line = method.current?.parentElement
    if (!line) return
    let ready = false
    let played = false
    const play = () => {
      if (!ready || played || !(window as Window & { __introDone?: boolean }).__introDone || motion.matches) return
      played = true
      const start = performance.now()
      const tick = (now: number) => {
        const progress = clamp01((now - start) / PLAYBACK_MS)
        render(progress)
        if (progress < 1) raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    }
    const observer = new IntersectionObserver(([entry]) => {
      ready = entry.isIntersecting
      play()
    }, { rootMargin: "-8% 0px -22% 0px", threshold: 0.9 })
    observer.observe(line)
    const reset = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting || !played || motion.matches) return
      cancelAnimationFrame(raf)
      played = false
      ready = false
      render(0)
    })
    reset.observe(host)
    window.addEventListener("intro:done", play)
    const finish = () => {
      if (!motion.matches) return
      observer.disconnect()
      cancelAnimationFrame(raf)
      render(1)
    }
    motion.addEventListener("change", finish)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(raf)
      reset.disconnect()
      window.removeEventListener("intro:done", play)
      motion.removeEventListener("change", finish)
    }
  }, [])

  const beats = {
    "--row-start": ROW_START,
    "--row-gap": ROW_GAP,
    "--row-len": ROW_LEN,
    "--sent": SENT,
    "--done": DONE,
    "--now-f": pct(NOW) / 100,
  } as CSSProperties

  return (
    <section className="trace-section" id="trace" aria-labelledby="trace-title">
      <div
        ref={scroller}
        className="trace-scroll"
        data-state="ok"
        style={{ ...beats, "--p": 1 } as CSSProperties}
      >
        <div className="inner">
          <div className="trace-head">
            <div className="section-meta">
              <span className="meta">
                <i className="pip" />
                02 / TRACE
              </span>
              <span className="meta">TRACE 7f3a·c0de·2026 · {SPANS.length} SPANS</span>
            </div>
            <h2 id="trace-title">
              Career, traced<span>.</span>
            </h2>
          </div>

          <div className="trace-panel">
            <div className="trace-req">
              <span className="trace-method" ref={method}>GET</span>
              <span className="trace-req-text" ref={typed}>
                {PATH}
              </span>
              <i className="trace-caret" aria-hidden="true" />
              <span className="trace-req-right">
                <span className="trace-pill" ref={pill}>
                  200 OK
                </span>
                <span className="trace-latency" ref={latency}>
                  {LATENCY.toLocaleString("en-IN")} ms
                </span>
              </span>
            </div>

            <div className="trace-axis" aria-hidden="true">
              <span className="trace-axis-label">SERVICE · OPERATION</span>
              <div className="trace-axis-track">
                {TICKS.map((y) => (
                  <span key={y} data-short={"’" + String(y).slice(2)} style={{ left: pct(y) + "%" }}>
                    {y}
                  </span>
                ))}
                <span className="now" data-short="" style={{ left: pct(NOW) + "%" }}>
                  NOW
                </span>
              </div>
              <span className="trace-axis-took">DURATION</span>
            </div>

            <ol className="trace-rows">
              {SPANS.map((s, i) => (
                <li
                  key={s.id}
                  className={
                    "trace-row" +
                    (s.id === active ? " on" : "") +
                    (s.open ? " open" : "") +
                    (s.point ? " point" : "") +
                    (s.depth === 0 ? " root" : "")
                  }
                  style={{ "--i": i, "--depth": s.depth } as CSSProperties}
                  onPointerEnter={() => setActive(s.id)}
                >
                  <span className="trace-name">
                    <b>{s.svc}</b> {s.op}
                  </span>
                  <span className="trace-track" aria-hidden="true">
                    <span
                      className="trace-bar"
                      style={{ left: pct(s.start) + "%", width: Math.max(0, pct(s.end) - pct(s.start)) + "%" }}
                    >
                      {s.marks?.map((m) => (
                        <i key={m} style={{ left: ((m - s.start) / (s.end - s.start)) * 100 + "%" }} />
                      ))}
                    </span>
                  </span>
                  <span className="trace-took">{s.took}</span>
                </li>
              ))}
              <li className="trace-playhead" aria-hidden="true" />
            </ol>

            <div className="trace-response">
              <div className="trace-status meta">
                <span className="ok">200 OK</span>
                <span>content-type: text/human</span>
                <span>{SPANS.length} spans</span>
                <span className="trace-hint">HOVER A SPAN TO INSPECT IT</span>
              </div>
              <div className="trace-out">
                <pre className="trace-body" aria-label="Response body">
                  {"{\n"}
                  {BODY.map(([k, v], i) => (
                    <span key={k} style={{ "--k": i } as CSSProperties}>
                      {"  "}
                      <b>&quot;{k}&quot;</b>: <em>&quot;{v}&quot;</em>
                      {i < BODY.length - 1 ? "," : ""}
                      {"\n"}
                    </span>
                  ))}
                  {"}"}
                </pre>
                <div className="trace-inspect" aria-hidden="true">
                  <span className="trace-inspect-id">
                    span <b>{span.svc}</b>
                  </span>
                  {span.attrs.map(([k, v]) => (
                    <span key={k}>
                      {k}=<em>&quot;{v}&quot;</em>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
