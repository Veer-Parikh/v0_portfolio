"use client"

import { useEffect, useRef, useState } from "react"
import { ArrowUp, ArrowUpRight, Check, Copy } from "lucide-react"
import { profile } from "@/lib/data"
import { ISTClock } from "./clock"

const channels = [
  { label: "Email", value: profile.email, href: `mailto:${profile.email}` },
  { label: "LinkedIn", value: "in/veer-parikh", href: profile.linkedin },
  { label: "GitHub", value: "@Veer-Parikh", href: profile.github },
  { label: "Phone", value: profile.phone, href: profile.phoneHref },
]

export default function Contact() {
  const [copied, setCopied] = useState(false)
  const timeout = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [user, domain] = profile.email.split("@")

  useEffect(() => () => clearTimeout(timeout.current), [])

  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(profile.email)
      setCopied(true)
      clearTimeout(timeout.current)
      timeout.current = setTimeout(() => setCopied(false), 2200)
    } catch {
      window.location.href = `mailto:${profile.email}`
    }
  }

  return (
    <section id="contact" className="contact-sheet" aria-labelledby="contact-title">
      <div className="inner">
        <div className="section-meta"><span className="meta"><i className="pip" />05 / CONTACT</span></div>
        <h2 id="contact-title">Let's build <em>something.</em></h2>
        <p className="contact-intro">A role, a collaboration or a gnarly backend problem — my inbox is always open.</p>
        <button className="contact-copy" type="button" onClick={copyEmail} aria-label={`Copy ${profile.email}`}>
          <span className="contact-label" role="status">
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? "Copied to clipboard" : "Click to copy"}
          </span>
          <span className="contact-address">{user}<b>@</b><wbr />{domain}</span>
        </button>

        <div className="contact-channels">
          {channels.map(channel => (
            <a href={channel.href} key={channel.label} target={channel.href.startsWith("http") ? "_blank" : undefined} rel="noreferrer">
              <span className="contact-label">{channel.label}<ArrowUpRight size={17} /></span>
              <strong>{channel.value}</strong>
            </a>
          ))}
          <a className="contact-resume" href={profile.resume} download>
            <span className="contact-label">Résumé<ArrowUpRight size={17} /></span>
            <strong>Download PDF</strong>
          </a>
        </div>
      </div>

      <footer className="contact-end">
        <div className="inner contact-colophon">
          <span>© {new Date().getFullYear()} {profile.name}</span>
          <span>Mumbai — <ISTClock /></span>
          <a href="#top">Back to top <ArrowUp size={14} /></a>
        </div>
        <div aria-hidden="true" className="contact-signature">{profile.name}</div>
      </footer>
    </section>
  )
}
