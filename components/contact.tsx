"use client"

import { useEffect, useRef, useState, type CSSProperties } from "react"
import { contact } from "@/lib/content"
import { getStage, setStage } from "@/lib/stage"
import { at, CONTACT } from "@/lib/world/math"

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
        <div className="surface" data-surface="rings" aria-hidden="true" />
        <div className="contact-text">
          <h2 id="contact-title" className="display">
            Contact
          </h2>
          <p>Hiring, or stuck on a backend problem? Write to me.</p>
          <a className="email display" href={`mailto:${contact.email}`} aria-label={contact.email}>
            {[...contact.email].map((ch, i) => (
              <span key={i} aria-hidden="true" style={{ transitionDelay: `${i * 14}ms` }}>
                {ch}
              </span>
            ))}
          </a>
          <button className="button" type="button" onClick={copy}>
            <span role="status">{copied ? "Copied" : "Copy address"}</span>
          </button>
        </div>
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
