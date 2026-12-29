"use client"

import type { CSSProperties } from "react"
import { skills } from "@/lib/content"
import { projects } from "@/lib/projects"
import { getStage, setStage, useStage } from "@/lib/stage"
import { groupHue, legible, tools } from "@/lib/tools"
import { LIGHT } from "@/lib/world/math"
import { ProjectLink } from "./project-links"

const open = (index: number) => setStage({ wanted: { kind: "group", index } })
/** Pick out one tool's ray, or none. */
const single = (tool: number | null) => setStage({ tool })

/**
 * The tech stack. With the room running, white light hits the skill disc and every name stands at the end
 * of a ray of its own, where the room puts it. Without it, this is a list beside a picture.
 */
export default function Spectrum() {
  const group = useStage((s) => s.group)
  return (
    <section className="light" data-scene="light" aria-labelledby="stack-title" style={{ "--hold": LIGHT.hold } as CSSProperties}>
      <div className="pin">
        <h2 id="stack-title" className="stack-title">
          What I work with
        </h2>
        <ul className="bands">
          {skills.map((s, g) => (
            <li key={s.group} className="band" style={{ "--hue": groupHue(g) } as CSSProperties}>
              <h3 className="display">{s.group}</h3>
              <ul>
                {tools.map(
                  (t, i) =>
                    t.group === g && (
                      <li
                        key={t.name}
                        className="ray"
                        style={{ "--ray": legible(t.hue) } as CSSProperties}
                        onPointerEnter={(e) => e.pointerType === "mouse" && single(i)}
                        onPointerLeave={(e) => e.pointerType === "mouse" && single(null)}
                        onClick={(e) => {
                          if (getStage().group !== g) open(g)
                          else if ((e.nativeEvent as PointerEvent).pointerType !== "mouse") single(getStage().tool === i ? null : i)
                        }}
                      >
                        <b>{t.name}</b>
                        {t.used.length > 0 && (
                          <span className="used">
                            {t.used.map((p) => (
                              <ProjectLink key={p} index={p} onFocus={() => single(i)} onBlur={() => single(null)} onClick={(e) => e.stopPropagation()}>
                                {projects[p].title}
                              </ProjectLink>
                            ))}
                          </span>
                        )}
                      </li>
                    ),
                )}
              </ul>
            </li>
          ))}
        </ul>
        <div className="stops hues" role="group" aria-label="Go to a group of tools">
          {skills.map((s, g) => (
            <button key={s.group} type="button" aria-label={s.group} aria-current={group === g ? "true" : undefined} style={{ "--hue": groupHue(g) } as CSSProperties} onClick={() => open(g)}>
              <i />
            </button>
          ))}
        </div>
        <img className="light-still" src="/stills/light.webp" alt="" width={1400} height={860} loading="lazy" decoding="async" />
      </div>
    </section>
  )
}
