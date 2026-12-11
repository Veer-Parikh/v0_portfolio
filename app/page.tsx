import IndexHeader, { Mark } from "@/components/index-header"
import SpecimenLoader from "@/components/specimen-loader"
import Hero from "@/components/hero-constellation"
import TraceSection from "@/components/trace-section"
import Toolkit from "@/components/toolkit"
import Projects from "@/components/projects"
import { profile } from "@/lib/data"

export default function Home() {
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <SpecimenLoader />
      <IndexHeader />
      <main id="main">
        <Hero />
        <Projects />
        <TraceSection />
        <Toolkit />
        <footer id="contact">
          <div className="inner">
            <div className="section-meta">
              <span className="meta">
                <i className="pip" />
                04 / CONTACT
              </span>
            </div>
            <h2>
              Get in touch<span>.</span>
            </h2>
            <a className="email" href={"mailto:" + profile.email}>
              {profile.email} ↗
            </a>
            <div className="footer-row">
              <a className="wordmark" href="#top">
                <Mark />
                Veer Parikh
              </a>
              <div>
                <a href={profile.github} target="_blank" rel="noreferrer">
                  GitHub ↗
                </a>
                <a href={profile.linkedin} target="_blank" rel="noreferrer">
                  LinkedIn ↗
                </a>
                <a href="#top">Back to top ↑</a>
              </div>
            </div>
          </div>
        </footer>
      </main>
    </>
  )
}
