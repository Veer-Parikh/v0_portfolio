import type { CSSProperties } from "react"
import { education, introduction, recognition } from "@/lib/content"
import { ABOUT, at } from "@/lib/world/math"

export default function About() {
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
