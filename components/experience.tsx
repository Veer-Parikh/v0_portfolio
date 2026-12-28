"use client"

import type { CSSProperties } from "react"
import Still from "./still"
import { roles } from "@/lib/content"
import { setStage, useStage } from "@/lib/stage"
import { at, EXPERIENCE, roleAt } from "@/lib/world/math"

export default function Experience() {
  const live = useStage((s) => s.live)
  const active = useStage((s) => s.role)
  return (
    <section
      className="experience"
      data-scene="experience"
      aria-labelledby="experience-title"
      style={{ "--hold": EXPERIENCE.hold } as CSSProperties}
    >
      <span className="anchor" id="experience" style={at(roleAt(0))} />
      <div className="pin">
        <div className="surface" data-surface="passes" aria-hidden="true" />
        <div className="experience-text">
          <h2 id="experience-title" className="display">
            Experience
          </h2>
          <ol className="roles">
            {roles.map((r, i) => {
              const row = (
                <>
                  <span className="when">{r.when}</span>
                  <span className="what">
                    <b>{r.org}</b> {r.title}
                  </span>
                </>
              )
              return (
                <li key={r.id} data-on={i === active || undefined} style={{ "--strap": r.strap } as CSSProperties}>
                  {live ? (
                    <button
                      type="button"
                      className="role"
                      aria-expanded={i === active}
                      aria-controls={`note-${r.id}`}
                      onClick={() => setStage({ wanted: { kind: "role", index: i } })}
                    >
                      {row}
                    </button>
                  ) : (
                    <div className="role">{row}</div>
                  )}
                  <div className="note" id={`note-${r.id}`}>
                    <p>{r.note}</p>
                  </div>
                </li>
              )
            })}
          </ol>
        </div>
        <div className="pass-stills" aria-hidden="true">
          {roles.map((r) => (
            <div key={r.id}>
              <img src={`/stills/pass-${r.id}.webp`} alt="" width={480} height={720} loading="lazy" decoding="async" />
              <Still name={`floor-${r.id}`} className="floor-still" width={800} height={456} />
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
