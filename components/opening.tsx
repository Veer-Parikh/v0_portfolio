"use client"

import type { ReactNode } from "react"
import { highlights, parts, role, skills } from "@/lib/content"
import { glide } from "@/lib/glide"
import type { Opening as Kind } from "@/lib/opening"
import { getStage } from "@/lib/stage"
import { TitleName } from "./nameplate"

/** Something said while an opening plays. The room says when. */
const Line = ({ big, children }: { big: string; children: ReactNode }) => (
  <li className="line">
    <p className="display">{big}</p>
    <p>{children}</p>
  </li>
)
/** What one of the openings says. The page shows only the words of the one that this visit got. */
const Act = ({ of, className, children }: { of: Kind; className?: string; children: ReactNode }) => (
  <ul className={`act ${className ?? ""}`} data-act={of}>
    {children}
  </ul>
)

/** What comes before the shelf when the room is running: Veer's name by itself, and then one of three openings. */
export default function Opening() {
  const skip = (e: { preventDefault(): void }) => {
    if (!getStage().live) return
    e.preventDefault()
    glide.toAnchor("work")
  }
  return (
    <div className="opening">
      <div className="title">
        <TitleName />
        <div className="title-line">
          <p className="display" aria-hidden="true">
            {role}
          </p>
          <p className="cue" aria-hidden="true">
            <i /> Scroll to begin
          </p>
          <a href="#work" onClick={skip}>
            Skip to the projects
          </a>
        </div>
      </div>
      {/* These stand in the tunnel as real letters, so here they are only for those who cannot see them. */}
      <Act of="grooves" className="unseen">
        {Object.values(highlights).map(([big, small]) => (
          <li key={big}>
            {big} {small}
          </li>
        ))}
      </Act>
      <Act of="pieces">
        <Line big={highlights.users.join(" ")}>Each of these discs is one of them.</Line>
        <Line big={highlights.second[0]}>{highlights.second[1]}. The bright stack is my team.</Line>
        <Line big="And seven projects">Here they come.</Line>
      </Act>
      <Act of="player">
        {parts.map(({ group, part }) => (
          <li key={group} className="part">
            <p>
              <b className="display">{group}</b> {part}
            </p>
            <p>{skills.find((s) => s.group === group)!.items.join(", ")}</p>
          </li>
        ))}
        <Line big="Put together, they play">Seven projects so far.</Line>
      </Act>
    </div>
  )
}
