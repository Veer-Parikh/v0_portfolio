"use client"
import { useEffect, useState } from "react"
import { profile } from "@/lib/data"

export function Mark() {
  return (
    <svg viewBox="0 0 34 34" width="32" height="32" fill="currentColor" aria-hidden="true">
      <path d="M1 5h6.8l8 16.4L24.4 5H32L16 34z" />
      <path d="M11.5 5h8.2l-4.1 8.1z" />
    </svg>
  )
}

export default function IndexHeader() {
  const [active, setActive] = useState("top")
  useEffect(() => {
    const ids = ["top", "projects", "trace", "contact"]
    let raf = 0
    const update = () => {
      raf = 0
      let current = "top"
      for (const id of ids) {
        if ((document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) <= innerHeight * 0.45)
          current = id
      }
      if (innerHeight + scrollY >= document.documentElement.scrollHeight - 2) current = "contact"
      setActive(current)
    }
    const queue = () => {
      if (!raf) raf = requestAnimationFrame(update)
    }
    update()
    addEventListener("scroll", queue, { passive: true })
    addEventListener("resize", queue)
    return () => {
      removeEventListener("scroll", queue)
      removeEventListener("resize", queue)
      cancelAnimationFrame(raf)
    }
  }, [])
  return (
    <header className="mast">
      <div className="inner mast-row">
        <a className="wordmark" href="#top" aria-label="Veer Parikh, back to index">
          <Mark /> <span>Veer Parikh</span>
        </a>
        <nav aria-label="Main navigation">
          {[
            ["top", "Index"],
            ["projects", "Work"],
            ["trace", "Journey"],
          ].map(([id, label]) => (
            <a key={id} href={"#" + id} aria-current={active === id ? "location" : undefined}>
              {label}
            </a>
          ))}
        </nav>
        <a href={"mailto:" + profile.email} className="get-in-touch">
          Get in touch <span>↗</span>
        </a>
      </div>
    </header>
  )
}
