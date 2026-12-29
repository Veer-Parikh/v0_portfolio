import type React from "react"
import type { Metadata, Viewport } from "next"
import { Analytics } from "@vercel/analytics/next"
import SiteHeader from "@/components/site-header"
import World from "@/components/world"
import { contact, job, site } from "@/lib/content"
import { sans, serif } from "@/lib/fonts"
import { chooseOpening } from "@/lib/opening"
import { page } from "@/lib/rooms"
import { CRAMPED, PORTRAIT, SHORT } from "@/lib/screen"
import { chooseTheme } from "@/lib/theme"
import "./globals.css"
import "@/components/site-header.css"
import "@/components/opening.css"
import "@/components/work.css"
import "@/components/experience.css"
import "@/components/about.css"
import "@/components/spectrum.css"
import "@/components/contact.css"
import "@/components/project.css"

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: site.title, template: "%s | Veer Parikh" },
  description: site.description,
  authors: [{ name: site.name, url: site.url }],
  creator: site.name,
  alternates: { canonical: "/" },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large" } },
  openGraph: {
    title: site.title,
    description: site.description,
    type: "website",
    url: "/",
    siteName: site.name,
    locale: "en_IN",
    images: [{ url: "/previews/home.jpg", width: 1200, height: 630, alt: "Veer Parikh in tall grooved letters behind a shelf of printed discs" }],
  },
  twitter: { card: "summary_large_image" },
  icons: {
    // With their sizes, a browser takes the one it needs rather than loading both to compare them.
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml", sizes: "any" },
      { url: "/icon.png", type: "image/png", sizes: "500x500" },
    ],
    apple: "/icon.png",
  },
}

// The colour scheme is set in globals.css. As a tag, it would restyle every element on each change of page.
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: page.light.ground },
    { media: "(prefers-color-scheme: dark)", color: page.dark.ground },
  ],
}

const person = {
  "@type": "Person",
  name: site.name,
  url: site.url,
  jobTitle: job,
  worksFor: {
    "@type": "Organization",
    name: "Multi Commodity Exchange of India Ltd.",
    alternateName: "MCX",
    url: "https://www.mcxindia.com/",
  },
  alumniOf: { "@type": "CollegeOrUniversity", name: "D.J. Sanghvi College of Engineering" },
  address: { "@type": "PostalAddress", addressLocality: "Mumbai", addressCountry: "IN" },
  email: `mailto:${contact.email}`,
  sameAs: [contact.github, contact.linkedin],
  knowsAbout: ["Artificial intelligence", "RAG pipelines", "AI agents", "Node.js", "Microservices", "Data systems"],
}
const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    person,
    { "@type": "WebSite", name: site.name, url: site.url, description: site.description, author: person },
  ],
}

/*
 * Runs before first paint. The 3D layout is only used when it can work, and is taken
 * away again if the room has not started in time, leaving the plain readable page.
 */
const chooseLayout = `(function(d){try{var c=navigator.connection;if(!window.WebGL2RenderingContext||c&&c.saveData||matchMedia("(prefers-reduced-motion: reduce)").matches)return;if(matchMedia("${CRAMPED}").matches){window.__short=true;return}d.classList.add("fx");if(innerHeight<${SHORT}||matchMedia("${PORTRAIT}").matches)d.classList.add("flow");window.__fx=setTimeout(function(){window.__fx=0;d.classList.remove("fx","flow")},15000)}catch(e){}})(document.documentElement)`

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `${chooseTheme};${chooseLayout};${chooseOpening}` }} />
      </head>
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        <World />
        <SiteHeader />
        {children}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
        />
        <Analytics />
      </body>
    </html>
  )
}
