"use client"

import Link from "next/link"
import { useEffect, useRef, useState, type CSSProperties } from "react"
import { contact } from "@/lib/content"
import { glide } from "@/lib/glide"
import { stay } from "@/lib/moves"
import { EXCHANGE, isLit, places, told } from "@/lib/places"
import { getStage, setStage, useStage } from "@/lib/stage"
import { at, CONTACT } from "@/lib/world/math"
import { ProjectLink } from "./project-links"

const links = [
  { label: "Résumé", href: contact.resume },
  { label: "LinkedIn", href: contact.linkedin },
  { label: "GitHub", href: contact.github },
  { label: contact.phone, href: contact.phoneHref },
]

export default function Contact() {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(contact.email)
    } catch {
      location.href = `mailto:${contact.email}`
      return
    }
    setCopied(true)
    setStage({ pulse: getStage().pulse + 1 })
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(false), 2400)
  }

  return (
    <section
      className="contact"
      data-scene="contact"
      aria-labelledby="contact-title"
      style={{ "--hold": CONTACT.hold } as CSSProperties}
    >
      <span className="anchor" id="contact" style={at(CONTACT.hold)} />
      <div className="pin">
        <div className="surface" data-surface="city" aria-hidden="true" />
        <div className="contact-text">
          <h2 id="contact-title" className="display">
            Contact
          </h2>
          <a className="email display" href={`mailto:${contact.email}`} aria-label={contact.email}>
            {[...contact.email].map((ch, i) => (
              <span key={i} aria-hidden="true" style={{ transitionDelay: `${i * 14}ms` }}>
                {ch}
              </span>
            ))}
          </a>
          <p>Hiring, or stuck on an AI problem? Write to me.</p>
          <button className="button" type="button" onClick={copy}>
            <span role="status">{copied ? "Copied" : "Copy address"}</span>
          </button>
        </div>
        <City />
        <img className="city-still" src="/stills/city.webp" alt="A small city at night on a black disc, with a building for every project around the one of MCX." width={1400} height={860} loading="lazy" decoding="async" />
        <footer>
          {links.map((l) => (
            <a key={l.href} href={l.href} {...(l.href.startsWith("tel:") ? {} : { target: "_blank", rel: "noreferrer" })}>
              {l.label}
            </a>
          ))}
          <span>Mumbai, India</span>
        </footer>
      </div>
    </section>
  )
}

/** The names of the places in the night city, each a way back to it. Only there while the room is running, which puts them where they belong. */
function City() {
  const lit = useStage((s) => s.lit)
  const live = useStage((s) => s.live)
  if (!live) return null
  return (
    <nav className="places" aria-label="Places in the city">
      <ul>
        {places.map((p, i) => {
          const on = isLit(lit, i)
          const props = {
            className: "place",
            "data-lit": on || undefined,
            style: { "--glow": p.glow } as CSSProperties,
            onPointerEnter: () => setStage({ place: i }),
            onPointerLeave: () => setStage({ place: null }),
            onFocus: () => setStage({ place: i }),
            onBlur: () => setStage({ place: null }),
            children: (
              <>
                <i aria-hidden="true" />
                {p.name}
                <span className="unseen">{on ? ", lit" : ", dark"}</span>
              </>
            ),
          }
          return (
            <li key={p.id}>
              {p.project !== null ? (
                <ProjectLink index={p.project} {...props} />
              ) : (
                <Link
                  href="/#experience"
                  onNavigate={(e) => {
                    e.preventDefault()
                    stay()
                    glide.toAnchor("experience")
                  }}
                  {...props}
                />
              )}
            </li>
          )
        })}
        <li>
          <button
            type="button"
            className="place"
            data-lit
            style={{ "--glow": EXCHANGE.glow } as CSSProperties}
            onClick={() => setStage({ wanted: { kind: "role", index: 0 }, place: null })}
            onPointerEnter={() => setStage({ place: places.length })}
            onPointerLeave={() => setStage({ place: null })}
            onFocus={() => setStage({ place: places.length })}
            onBlur={() => setStage({ place: null })}
          >
            <i aria-hidden="true" />
            <span className="unseen">{EXCHANGE.name}, </span>
            {EXCHANGE.note}
          </button>
        </li>
      </ul>
      <p className="told">{told(lit)}</p>
    </nav>
  )
}
