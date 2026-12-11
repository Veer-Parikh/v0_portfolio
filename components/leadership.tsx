"use client"

import { useRef, useState, type CSSProperties } from "react"
import { community } from "@/lib/data"

const straps = ["#5165b4", "#486f66", "#846681"]

export default function Leadership() {
  const [active, select] = useState(0)
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const entry = community[active]

  return (
    <section id="community" className="passes" aria-labelledby="passes-title">
      <div className="inner passes-heading">
        <div className="section-meta"><span className="meta"><i className="pip" />04 / COMMUNITY</span></div>
        <h2 id="passes-title">Leadership &amp; <em>community.</em></h2>
      </div>
      <div className="pass-gallery">
        <div className="pass-stage" onKeyDown={event => {
          const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0
          if (!step) return
          event.preventDefault()
          const next = (active + step + community.length) % community.length
          select(next)
          buttons.current[next]?.focus({ preventScroll: true })
        }}>
          {community.map((item, i) => {
            const slot = (i - active + community.length) % community.length
            const side = slot === 0 ? 0 : slot === 1 ? 1 : -1
            return (
              <div className="pass-slot" key={item.org} data-center={side === 0}
                style={{ "--side": side, "--strap": straps[i], "--phase": -(i * 2.7) + "s" } as CSSProperties}>
                <div className="pass-pendulum">
                  <span className="pass-ribbon" aria-hidden="true" />
                  <span className="pass-hook" aria-hidden="true" />
                  <button type="button" ref={el => { buttons.current[i] = el }} className="pass-sleeve"
                    aria-pressed={active === i} aria-label={item.org + ", " + item.title} onClick={() => select(i)}>
                    <span className="pass-insert">
                      <span className="pass-org">{item.org}</span>
                      <img src={item.image} alt="" loading="lazy" />
                      <strong>{item.title}</strong>
                      <span className="pass-bottom"><i aria-hidden="true" />{item.period}</span>
                    </span>
                  </button>
                </div>
              </div>
            )
          })}
        </div>
        <div className="pass-caption" aria-live="polite" aria-atomic="true">
          <strong>{entry.org}</strong>
          <p key={entry.org}>{entry.description}</p>
        </div>
      </div>
    </section>
  )
}
