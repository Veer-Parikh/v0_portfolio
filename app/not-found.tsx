import type { Metadata } from "next"
import { BackToWork } from "@/components/project-links"

export const metadata: Metadata = { title: "Page not found", robots: { index: false } }

export default function NotFound() {
  return (
    <main id="main" className="project missing">
      <div className="surface" data-surface="case" aria-hidden="true" />
      <div className="project-text">
        <h1 className="display">There’s no disc in this case.</h1>
        <p className="project-summary">The page you’re after doesn’t exist, or it has moved.</p>
        <BackToWork className="button">See all work</BackToWork>
      </div>
    </main>
  )
}
