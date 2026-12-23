"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useRef } from "react"
import { contact } from "@/lib/content"
import { glide } from "@/lib/glide"
import { stay } from "@/lib/moves"
import { useGo } from "@/lib/navigate"
import { getStage, useStage } from "@/lib/stage"
import Lights from "./lights"

const sections = [
  ["work", "Work"],
  ["experience", "Experience"],
  ["about", "About"],
  ["contact", "Contact"],
] as const

export default function SiteHeader() {
  const home = usePathname() === "/"
  const scene = useStage((s) => s.scene)
  const menu = useRef<HTMLDetailsElement>(null)
  const go = useGo()

  const visit = (id: string) => (e: { preventDefault: () => void }) => {
    if (menu.current) menu.current.open = false
    if (!getStage().live) return
    e.preventDefault()
    if (!home) return go(id ? `/#${id}` : "/")
    stay()
    history.replaceState(history.state, "", id ? `/#${id}` : "/")
    glide.toAnchor(id)
  }
  const links = sections.map(([id, label]) => (
    <Link key={id} href={`/#${id}`} onNavigate={visit(id)} aria-current={home && scene === id ? "location" : undefined}>
      {label}
    </Link>
  ))
  const resume = (
    <a className="button" href={contact.resume} target="_blank" rel="noreferrer">
      Résumé
    </a>
  )

  return (
    <header className="site-header" data-home={home || undefined}>
      <Link className="site-name" href="/" onNavigate={visit("")}>
        <i className="mark" aria-hidden="true" />
        <span>Veer Parikh</span>
      </Link>
      <nav className="site-nav" aria-label="Main">
        {links}
        {resume}
      </nav>
      <Lights />
      <details className="site-menu" ref={menu}>
        <summary>Menu</summary>
        <nav aria-label="Main">
          {links}
          {resume}
        </nav>
      </details>
    </header>
  )
}
