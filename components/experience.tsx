"use client"

import type { CSSProperties } from "react"
import Still from "./still"
import { journey, roles, woven } from "@/lib/content"
import { painted, straps } from "@/lib/rooms"
import { setStage, useStage } from "@/lib/stage"
import { at, EXPERIENCE, stopAt } from "@/lib/world/math"

export default function Experience() {
  const active = useStage((s) => s.role)
  return (
    <section
      className="experience"
      data-scene="experience"
      aria-labelledby="experience-title"
      style={{ "--hold": EXPERIENCE.hold } as CSSProperties}
    >
      <span className="anchor" id="experience" style={at(stopAt(0))} />
      <div className="pin">
        <div className="surface" data-surface="lanyard" aria-hidden="true" />
        <h2 id="experience-title" className="display">
          Experience
        </h2>
        <ol className="roles">
          {journey.map((i, k) => {
            const r = roles[i]
            return (
              <li key={r.id} className="painted" style={painted(straps[k])}>
                <img src={`/stills/pass-${r.id}.webp`} alt="" width={480} height={720} loading="lazy" decoding="async" />
                <p className="when">{r.when}</p>
                <h3 className="display">{r.org}</h3>
                <p className="job">{r.title}</p>
                <p className="note">{r.note}</p>
              </li>
            )
          })}
        </ol>
        <p className="woven display">{woven}</p>
        <Still name="weave" className="weave-still" width={1400} height={666} />
        <div className="straps" role="group" aria-label="Go to a role">
          {journey.map((i) => (
            <button
              key={roles[i].id}
              type="button"
              aria-current={i === active ? "true" : undefined}
              style={{ "--strap": roles[i].strap } as CSSProperties}
              onClick={() => setStage({ wanted: { kind: "role", index: i } })}
            >
              <i />
              <span>{roles[i].org}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
