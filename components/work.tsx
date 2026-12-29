import type { CSSProperties } from "react"
import { role } from "@/lib/content"
import { projects } from "@/lib/projects"
import { painted, rooms } from "@/lib/rooms"
import { at, LEAD, OPENING, timeline } from "@/lib/world/math"
import Nameplate from "./nameplate"
import Opening from "./opening"
import { Arrangements, Names, ProjectLink, Stops } from "./project-links"
import Still from "./still"

const work = timeline(projects.length)

export default function Work() {
  return (
    <section
      className="work"
      data-scene="work"
      aria-labelledby="name"
      style={{ "--hold": LEAD + work.length } as CSSProperties}
    >
      <span className="anchor" id="work" style={at(OPENING.play + 0.4)} />
      <div className="pin">
        <div className="surface" data-surface="work" aria-hidden="true" />
        <Opening />
        <div className="hero">
          <Nameplate />
          <div className="hero-line">
            <p className="display">{role}</p>
            <div className="hero-side">
              <p>Each disc is a project.</p>
              <Arrangements />
            </div>
          </div>
        </div>
        <Names />
        <h2 className="unseen">Work</h2>
        <ol className="tour">
          {projects.map((p, i) => (
            <li key={p.slug} className="painted" style={painted(rooms[i])}>
              <article>
                <h3 className="serif">{p.title}</h3>
                <p>{p.summary}</p>
                <ProjectLink index={i} className="button">
                  Open {p.title}
                </ProjectLink>
              </article>
              <Still name={p.slug} width={640} height={640} />
            </li>
          ))}
        </ol>
        <Stops />
      </div>
    </section>
  )
}
