import type { CSSProperties } from "react"
import { headline } from "@/lib/content"
import { projects } from "@/lib/projects"
import { at, timeline } from "@/lib/world/math"
import { Arrangements, Names, ProjectLink, Stops } from "./project-links"

const work = timeline(projects.length)

export default function Work() {
  return (
    <section
      className="work"
      data-scene="work"
      aria-labelledby="headline"
      style={{ "--hold": work.length } as CSSProperties}
    >
      <span className="anchor" id="work" style={at(work.stationAt(0))} />
      <div className="pin">
        <div className="surface" data-surface="work" aria-hidden="true" />
        <div className="hero">
          <h1 id="headline" className="display">
            {headline}
          </h1>
          <div className="hero-side">
            <p>
              I’m Veer, a Graduate Engineer Trainee in AI at MCX in Mumbai. Each disc is a project. Open one to see what
              it does.
            </p>
            <Arrangements />
          </div>
        </div>
        <Names />
        <h2 className="unseen">Work</h2>
        <ol className="tour">
          {projects.map((p, i) => (
            <li key={p.slug} style={{ "--room": p.room, "--room-ink": p.ink } as CSSProperties}>
              <article>
                <h3 className="serif">{p.title}</h3>
                <p>{p.summary}</p>
                <ProjectLink index={i} className="button">
                  Open {p.title}
                </ProjectLink>
              </article>
              <img src={`/stills/${p.slug}.webp`} alt="" width={640} height={640} loading="lazy" decoding="async" />
            </li>
          ))}
        </ol>
        <Stops />
      </div>
    </section>
  )
}
