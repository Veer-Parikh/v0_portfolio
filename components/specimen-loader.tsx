"use client"

import { useEffect, useRef, useState } from "react"
import { specimen } from "@/lib/glyphs"
import { easeInOut, easeOut, morphAlong, morphPath, range } from "@/lib/path-morph"

/*
 * First-visit loading reel, modelled on a type-specimen film: metric guides draw in,
 * a glyph is traced along its real bezier outline (anchors + handles), fills, then the
 * reel ticks through glyphs, weights and widths before a line of code types out.
 * All outlines come from Instrument Sans (lib/glyphs.ts), so every morph is real.
 */

const S = 0.95 // font units -> stage units
const BASE = 860 // baseline y on the 1000 x 1250 stage
const CENTER = 560
const M = specimen.metrics
const GUIDES = [
  { name: "cap-height", value: M.cap, y: BASE - M.cap * S },
  { name: "x-height", value: M.x, y: BASE - M.x * S },
  { name: "baseline", value: 0, y: BASE },
  { name: "descender", value: M.descender, y: BASE - M.descender * S },
]
const REEL = ["a", "b", "c", "d", "e", "f", "g", "h", "K", "L", "M", "N", "#", "$", "%", "&", "i", "j", "k"]
// Reel index the big glyph lands on, and when.
const STOPS = [
  { at: 1.55, index: 0, glyph: specimen.a },
  { at: 1.85, index: 6, glyph: specimen.g },
  { at: 2.1, index: 11, glyph: specimen.N },
  { at: 2.32, index: 15, glyph: specimen.amp },
  { at: 2.52, index: 18, glyph: specimen.k },
]
const CODE = ["const ship = (idea) => build(idea)", "while (loaded < 100) loaded++"]
const END = 4.95
const EXIT = 0.75
const KEY = "vp-intro"
// Live reel instances; lets a Strict Mode unmount/remount tell itself apart from a real unmount.
let live = 0

function reelIndex(t: number) {
  if (t <= STOPS[0].at) return 0
  for (let i = 1; i < STOPS.length; i++) {
    const a = STOPS[i - 1],
      b = STOPS[i]
    if (t <= b.at) return a.index + (b.index - a.index) * easeInOut(range(t, a.at, b.at))
  }
  return STOPS[STOPS.length - 1].index
}

export default function SpecimenLoader() {
  const root = useRef<HTMLDivElement>(null)
  const [gone, setGone] = useState(false)

  useEffect(() => {
    const el = root.current
    const html = document.documentElement
    const finish = () => {
      ;(window as unknown as { __introDone?: boolean }).__introDone = true
      window.dispatchEvent(new Event("intro:done"))
    }
    let seen = false
    try {
      seen = !!sessionStorage.getItem(KEY) && !new URLSearchParams(location.search).has("intro")
    } catch {}
    if (!seen) html.classList.remove("intro-seen")
    // Dev aid: ?introAt=2.3 freezes the reel at that second.
    const frozen =
      process.env.NODE_ENV !== "production" ? parseFloat(new URLSearchParams(location.search).get("introAt") ?? "") : NaN
    if (!isNaN(frozen)) {
      seen = false
      html.classList.remove("intro-seen")
    }
    if (!el || seen || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      html.classList.remove("intro-running")
      setGone(true)
      finish()
      return
    }
    // The "seen" flag is written once the reel actually plays out (see the exit below), not here:
    // writing it up front let React Strict Mode's dev remount read it back and kill the reel.
    // ?intro in the URL replays it on demand.
    html.classList.add("intro-running")
    live++

    const q = <T extends Element>(s: string) => el.querySelector(s) as T
    const qa = (s: string) => Array.from(el.querySelectorAll<SVGElement>(s))
    const guides = qa(".sl-guide")
    const glyph = q<SVGGElement>(".sl-glyph")
    const main = q<SVGPathElement>(".sl-main")
    const ghostA = q<SVGPathElement>(".sl-ghost-a")
    const ghostB = q<SVGPathElement>(".sl-ghost-b")
    const handles = q<SVGGElement>(".sl-handles")
    const stack = qa(".sl-stack")
    const lsb = q<SVGLineElement>(".sl-lsb")
    const rsb = q<SVGLineElement>(".sl-rsb")
    const reel = q<SVGGElement>(".sl-reel")
    const reelItems = qa(".sl-reel text")
    const code = qa(".sl-code text")
    const caret = q<SVGRectElement>(".sl-caret")
    const counter = q<SVGTextElement>(".sl-counter")
    const axis = q<SVGTextElement>(".sl-axis")

    let raf = 0,
      start = 0,
      skipAt = Infinity,
      fired = false,
      lastPhase = ""

    const place = (advance: number, scale = 1) => {
      const tx = CENTER - (advance * S * scale) / 2
      glyph.setAttribute("transform", `translate(${tx} ${BASE}) scale(${S * scale})`)
      lsb.setAttribute("x1", "" + tx)
      lsb.setAttribute("x2", "" + tx)
      rsb.setAttribute("x1", "" + (tx + advance * S * scale))
      rsb.setAttribute("x2", "" + (tx + advance * S * scale))
    }
    const set = (node: Element, attr: string, value: string | number) => node.setAttribute(attr, "" + value)

    const frame = (now: number) => {
      if (!start) start = now
      let t = isNaN(frozen) ? (now - start) / 1000 : frozen
      if (t > skipAt) t = Math.max(t, END)
      // Guides sweep out from the centre, staggered.
      guides.forEach((g, i) => {
        const p = easeOut(range(t, 0.05 + i * 0.09, 0.75 + i * 0.09))
        const line = g.firstElementChild as SVGLineElement
        set(line, "x1", 500 - p * 2600)
        set(line, "x2", 500 + p * 2600)
        g.style.opacity = "" + Math.min(1, p * 1.4)
      })
      const side = easeOut(range(t, 0.3, 0.9)) * (1 - range(t, 3.75, 3.95))
      lsb.style.opacity = rsb.style.opacity = "" + side

      let phase = "trace"
      if (t < 1.55) {
        // 1. Trace the outline, reveal its construction, then fill.
        place(specimen.a.advance)
        set(main, "d", specimen.a.d)
        main.style.strokeDashoffset = "" + (1 - easeInOut(range(t, 0.42, 1.3)))
        main.style.fillOpacity = "" + easeOut(range(t, 1.15, 1.5))
        main.style.strokeOpacity = "1"
        handles.style.opacity = "" + range(t, 0.55, 0.8) * (1 - range(t, 1.3, 1.55))
        if (t > 0.55) phase = "handles"
      } else if (t < 2.6) {
        // 2. Glyph reel.
        phase = "reel"
        let stop = STOPS[0]
        for (const s of STOPS) if (t >= s.at) stop = s
        place(stop.glyph.advance)
        set(main, "d", stop.glyph.d)
        main.style.strokeDashoffset = "0"
        main.style.fillOpacity = "1"
        handles.style.opacity = "0"
      } else if (t < 3.3) {
        // 3. Weight axis: stacked contours, fill morphs 400 -> 700 -> 400.
        phase = "weight"
        const w = Math.sin(Math.PI * easeInOut(range(t, 2.68, 3.25)))
        place(specimen.a.advance)
        set(main, "d", morphAlong(specimen.weights, w))
        main.style.fillOpacity = "" + (0.25 + 0.75 * range(t, 2.62, 2.8))
        axis.textContent = `wght ${Math.round(400 + w * 300)}   wdth 100`
      } else if (t < 3.95) {
        // 4. Width axis on R: 75 -> 100 -> 75, sidebearings follow.
        phase = "width"
        const w = Math.sin(Math.PI * easeInOut(range(t, 3.32, 3.9)))
        const adv = specimen.Rnarrow.advance + (specimen.R.advance - specimen.Rnarrow.advance) * w
        place(adv)
        set(main, "d", morphPath(specimen.Rnarrow.d, specimen.R.d, w))
        main.style.fillOpacity = "1"
        const tx = (CENTER - (adv * S) / 2 - (CENTER - (specimen.Rnarrow.advance * S) / 2)) / S
        const tw = (CENTER - (adv * S) / 2 - (CENTER - (specimen.R.advance * S) / 2)) / S
        set(ghostA, "transform", `translate(${-tx} 0)`)
        set(ghostB, "transform", `translate(${-tw} 0)`)
        axis.textContent = `wght 400   wdth ${Math.round(75 + w * 25)}`
      } else {
        phase = "code"
      }
      glyph.style.opacity = "" + (1 - range(t, 3.9, 4.05))

      // Stacked weight contours fade in one by one, then out.
      stack.forEach((s, i) => {
        s.style.opacity = "" + range(t, 2.6 + i * 0.05, 2.75 + i * 0.05) * (1 - range(t, 3.15, 3.3))
      })
      const ghosts = range(t, 3.3, 3.45) * (1 - range(t, 3.85, 3.95))
      ghostA.style.opacity = ghostB.style.opacity = "" + ghosts

      // Reel column ticks with the big glyph.
      const idx = reelIndex(t)
      set(reel, "transform", `translate(0 ${-idx * 66})`)
      reel.style.opacity = "" + range(t, 1.45, 1.6) * (1 - range(t, 2.6, 2.8))
      reelItems.forEach((item, i) => {
        item.classList.toggle("on", Math.round(idx) === i)
        item.style.opacity = "" + Math.max(0, 1 - Math.abs(i - idx) / 6)
      })

      // Code types out.
      let typed = Math.floor(Math.max(0, t - 3.95) * 95),
        caretLine: SVGTextElement | null = null,
        cy = 0
      code.forEach((line, i) => {
        const text = CODE[i]
        const n = Math.max(0, Math.min(text.length, typed))
        if (line.textContent !== text.slice(0, n)) line.textContent = text.slice(0, n)
        if (typed > 0 && n > 0) {
          caretLine = line as SVGTextElement
          cy = i
        }
        typed -= text.length + 6
      })
      // Measure the rendered run (ligatures change widths) to park the caret after it.
      const runWidth = caretLine ? (caretLine as SVGTextElement).getComputedTextLength() : 0
      set(caret, "x", 120 + runWidth + 6)
      set(caret, "y", 520 + cy * 70 - 34)
      caret.style.opacity = t > 3.93 && Math.floor(t * 3.4) % 2 === 0 ? "1" : t > 3.93 ? "0.2" : "0"

      counter.textContent = String(Math.round(100 * range(t, 0, END - 0.15))).padStart(3, "0")
      if (phase !== lastPhase) {
        el.dataset.phase = phase
        lastPhase = phase
      }

      // Exit: the stage lifts like a curtain.
      const out = easeInOut(range(t, END, END + EXIT))
      el.style.clipPath = `inset(0 0 ${out * 100}% 0)`
      if (out > 0.05 && !fired) {
        fired = true
        try {
          sessionStorage.setItem(KEY, "1")
        } catch {}
        html.classList.remove("intro-running")
        finish()
      }
      if (out >= 1) {
        setGone(true)
        return
      }
      raf = requestAnimationFrame(frame)
    }
    const skip = () => {
      if (skipAt === Infinity) skipAt = 0
    }
    raf = requestAnimationFrame(frame)
    addEventListener("keydown", skip)
    el.addEventListener("pointerdown", skip)
    return () => {
      cancelAnimationFrame(raf)
      removeEventListener("keydown", skip)
      el.removeEventListener("pointerdown", skip)
      live--
      if (fired) return
      // A Strict Mode remount starts a fresh reel straight away; only a real unmount releases the page.
      setTimeout(() => {
        if (live) return
        html.classList.remove("intro-running")
        finish()
      })
    }
  }, [])

  if (gone) return null
  const a = specimen.a
  return (
    <div className="specimen-loader" ref={root} aria-hidden="true" data-phase="trace">
      <svg className="sl-stage" viewBox="0 0 1000 1250" overflow="visible">
        {GUIDES.map((g) => (
          <g className="sl-guide" key={g.name}>
            <line y1={g.y} y2={g.y} x1="500" x2="500" />
            <text x="996" y={g.y - 9} textAnchor="end">
              {g.name}
            </text>
            <text x="996" y={g.y + 22} textAnchor="end" className="sl-value">
              {g.value}
            </text>
          </g>
        ))}
        <line className="sl-side sl-lsb" y1="-200" y2="1450" />
        <line className="sl-side sl-rsb" y1="-200" y2="1450" />

        <g className="sl-glyph">
          {specimen.weights.map((d, i) => (
            <path key={i} className="sl-stack" d={d} />
          ))}
          <path className="sl-ghost sl-ghost-a" d={specimen.Rnarrow.d} />
          <path className="sl-ghost sl-ghost-b" d={specimen.R.d} />
          <path className="sl-main" d={a.d} pathLength={1} />
          <g className="sl-handles">
            {a.handles.map(([x1, y1, x2, y2], i) => (
              <line key={"h" + i} x1={x1} y1={y1} x2={x2} y2={y2} />
            ))}
            {a.handles
              .filter((_, i) => i % 2 === 0)
              .map(([, , x, y], i) => (
                <circle key={"c" + i} cx={x} cy={y} r="7" style={{ transitionDelay: i * 14 + "ms" }} />
              ))}
            {a.anchors.map(([x, y], i) => (
              <rect key={"a" + i} x={x - 7} y={y - 7} width="14" height="14" style={{ transitionDelay: i * 14 + "ms" }} />
            ))}
          </g>
        </g>

        <g className="sl-reel-window">
          <g className="sl-reel">
            {REEL.map((c, i) => (
              <text key={i} x="64" y={BASE - 250 + i * 66} textAnchor="middle">
                {c}
              </text>
            ))}
          </g>
        </g>

        <g className="sl-code">
          {CODE.map((_, i) => (
            <text key={i} x="120" y={520 + i * 70} />
          ))}
          <rect className="sl-caret" width="18" height="44" x="120" y="486" />
        </g>

        <g className="sl-hud">
          <text x="4" y="-46">
            SPECIMEN / 01
          </text>
          <text x="500" y="-46" textAnchor="middle">
            INSTRUMENT SANS — VARIABLE
          </text>
          <text x="996" y="-46" textAnchor="end">
            LOADING <tspan className="sl-counter">000</tspan>%
          </text>
          <text x="4" y="1296" className="sl-axis">
            wght 400 wdth 100
          </text>
          <text x="996" y="1296" textAnchor="end">
            UPM 1000 · BEZIER OUTLINE
          </text>
        </g>
      </svg>
    </div>
  )
}
