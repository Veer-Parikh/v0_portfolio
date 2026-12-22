"use client"

import type { CSSProperties } from "react"
import { education, introduction, recognition, skills } from "@/lib/content"
import { setStage, useStage } from "@/lib/stage"
import { ABOUT, at } from "@/lib/world/math"

export default function About() {
  const track = useStage((s) => s.track)
  return (
    <section
      className="about"
      data-scene="about"
      aria-labelledby="about-title"
      style={{ "--hold": ABOUT.hold } as CSSProperties}
    >
      <span className="anchor" id="about" style={at(0.4)} />
      <div className="pin">
        <div className="surface" data-surface="record" aria-hidden="true" />
        <div className="about-text">
          <h2 id="about-title" className="display">
            About
          </h2>
          <p className="lead">{introduction}</p>
          <dl className="facts">
            {skills.map((g, i) => (
              <div
                key={g.group}
                data-on={track === i || undefined}
                onPointerEnter={() => setStage({ track: i })}
                onPointerLeave={() => setStage({ track: null })}
              >
                <dt>{g.group}</dt>
                <dd>{g.items.join(", ")}</dd>
              </div>
            ))}
            <div>
              <dt>Education</dt>
              <dd>
                {education.degree}. {education.place}.
              </dd>
            </div>
            <div>
              <dt>Recognition</dt>
              <dd>
                {recognition.map((r) => (
                  <a key={r.href} href={r.href} target="_blank" rel="noreferrer">
                    {r.title}
                  </a>
                ))}
              </dd>
            </div>
          </dl>
        </div>
        <img className="record-still" src="/stills/record.webp" alt="" width={900} height={900} loading="lazy" decoding="async" />
      </div>
    </section>
  )
}
