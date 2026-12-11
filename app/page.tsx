import IndexHeader from "@/components/index-header"
import SpecimenLoader from "@/components/specimen-loader"
import Hero from "@/components/hero-constellation"
import TraceSection from "@/components/trace-section"
import CurrentRoleCard from "@/components/current-role-card"
import Leadership from "@/components/leadership"
import Toolkit from "@/components/toolkit"
import Projects from "@/components/projects"
import Contact from "@/components/contact"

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
        <CurrentRoleCard />
        <Toolkit />
        <Leadership />
        <Contact />
      </main>
    </>
  )
}
