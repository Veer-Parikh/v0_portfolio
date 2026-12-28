"use client"

import Link from "next/link"
import type { ComponentProps } from "react"
import { useGo } from "@/lib/navigate"
import { projects } from "@/lib/projects"
import { getStage, LAYOUTS, setStage, useStage } from "@/lib/stage"

/** Link to a project's page that starts opening its case straight away. */
export function ProjectLink({ index, ...props }: { index: number } & Omit<ComponentProps<typeof Link>, "href">) {
  const go = useGo()
  const href = `/work/${projects[index].slug}`
  return (
    <Link
      href={href}
      onNavigate={(e) => {
        if (!getStage().live) return
        e.preventDefault()
        go(href, { opening: index })
      }}
      {...props}
    />
  )
}

export function BackToWork(props: Omit<ComponentProps<typeof Link>, "href">) {
  const go = useGo()
  return (
    <Link
      href="/"
      scroll={false}
      onNavigate={(e) => {
        if (!getStage().live) return
        e.preventDefault()
        go("/", { returning: true })
      }}
      {...props}
    />
  )
}

/** Starts the story of a project. The plain page already shows all of it. */
export function ShowMe({ children }: { children: string }) {
  const live = useStage((s) => s.live)
  if (!live) return null
  return (
    <button type="button" className="show-me" onClick={() => setStage({ wanted: { kind: "part", index: 0 } })}>
      {children}
    </button>
  )
}

/** The row of names under the shelf. Pointing at one lifts its case. */
export function Names() {
  const hover = useStage((s) => s.hover)
  return (
    <nav className="names" aria-label="Projects">
      {projects.map((p, i) => (
        <ProjectLink
          key={p.slug}
          index={i}
          data-on={hover === i || undefined}
          style={{ "--disc-light": p.colors[0], "--disc-dark": p.dark.ink } as React.CSSProperties}
          onPointerEnter={() => setStage({ hover: i })}
          onPointerLeave={() => setStage({ hover: null })}
          onFocus={() => setStage({ hover: i })}
          onBlur={() => setStage({ hover: null })}
        >
          <b>{p.title}</b>
          <span>{p.kind}</span>
        </ProjectLink>
      ))}
    </nav>
  )
}

/** Jump straight to a project on the tour. */
export function Stops() {
  const station = useStage((s) => s.station)
  return (
    <div className="stops" role="group" aria-label="Go to a project">
      {projects.map((p, i) => (
        <button
          key={p.slug}
          type="button"
          aria-label={p.title}
          aria-current={station === i ? "true" : undefined}
          onClick={() => setStage({ wanted: { kind: "station", index: i } })}
        >
          <i />
        </button>
      ))}
    </div>
  )
}

const label = { shelf: "Shelf", wave: "Wave", arc: "Arc", skewed: "Skewed" }

export function Arrangements() {
  const layout = useStage((s) => s.layout)
  return (
    <div className="arrangements" role="group" aria-label="Arrange the discs">
      {LAYOUTS.map((l) => (
        <button key={l} type="button" aria-pressed={l === layout} onClick={() => setStage({ layout: l })}>
          {label[l]}
        </button>
      ))}
    </div>
  )
}
