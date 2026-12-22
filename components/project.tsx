import type { CSSProperties } from "react"
import { projects } from "@/lib/projects"
import { BackToWork, ProjectLink } from "./project-links"

export default function ProjectView({ index }: { index: number }) {
  const p = projects[index]
  const n = projects.length
  const previous = (index + n - 1) % n
  const next = (index + 1) % n
  return (
    <main id="main" className="project" style={{ "--room": p.room, "--room-ink": p.ink } as CSSProperties}>
      <div className="surface" data-surface="case" aria-hidden="true" />
      <BackToWork className="project-back">Back to all work</BackToWork>
      <img className="project-still" src={`/stills/${p.slug}-open.webp`} alt="" width={1200} height={760} loading="lazy" decoding="async" />
      <div className="project-text">
        <h1 className="serif">{p.title}</h1>
        <p className="project-summary">{p.summary}</p>
        <ul className="project-does">
          {p.does.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
        <p className="project-tools">
          <b>Built with</b> {p.tools.join(", ")}
        </p>
        {p.link && (
          <a className="button" href={p.link.href} target="_blank" rel="noreferrer">
            {p.link.label}
          </a>
        )}
      </div>
      <nav className="project-nav" aria-label="More projects">
        <ProjectLink index={previous}>
          Previous <b>{projects[previous].title}</b>
        </ProjectLink>
        <ProjectLink index={next}>
          Next <b>{projects[next].title}</b>
        </ProjectLink>
      </nav>
    </main>
  )
}
