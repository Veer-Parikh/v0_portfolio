import { projects } from "@/lib/projects"
import { painted, rooms } from "@/lib/rooms"
import { tales } from "@/lib/tales"
import { STORY } from "@/lib/world/math"
import { BackToWork, ProjectLink, ShowMe } from "./project-links"
import Still from "./still"

export default function ProjectView({ index }: { index: number }) {
  const p = projects[index]
  const { parts, note } = tales[index]
  const n = projects.length
  const previous = (index + n - 1) % n
  const next = (index + 1) % n
  return (
    <main id="main" className="project tale painted" style={{ ...painted(rooms[index]), "--long": STORY.length + 1 } as React.CSSProperties}>
      <div className="pin">
        <div className="surface" data-surface="case" aria-hidden="true" />
        <BackToWork className="project-back">Back to all work</BackToWork>
        <div className="project-text">
          <div className="project-first">
            <Still className="project-still" name={`${p.slug}-0`} width={1000} height={760} />
            <div>
              <h1 className="serif">{p.title}</h1>
              <p className="project-summary">{p.summary}</p>
              <ShowMe>See what it does</ShowMe>
            </div>
          </div>
          <ol className="project-parts">
            {parts.map(({ title, text }, i) => (
              <li key={title}>
                <Still className="project-still" name={`${p.slug}-${i + 1}`} width={1000} height={760} />
                <div>
                  <h2 className="serif">{title}</h2>
                  <p>{text}</p>
                  {i === 0 && note && <p className="project-note">{note}</p>}
                </div>
              </li>
            ))}
          </ol>
          <div className="project-end">
            <p className="project-tools">
              <b>Built with</b> {p.tools.join(", ")}
            </p>
            {p.link && (
              <a className="button" href={p.link.href} target="_blank" rel="noreferrer">
                {p.link.label}
              </a>
            )}
            <p className="project-onwards">
              Next
              <ProjectLink index={next} className="serif">
                {projects[next].title}
              </ProjectLink>
            </p>
          </div>
        </div>
        <nav className="project-nav" aria-label="More projects">
          <ProjectLink index={previous}>
            Previous <b>{projects[previous].title}</b>
          </ProjectLink>
          <ProjectLink index={next}>
            Next <b>{projects[next].title}</b>
          </ProjectLink>
        </nav>
      </div>
    </main>
  )
}
