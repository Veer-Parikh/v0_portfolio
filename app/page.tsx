import About from "@/components/about"
import Contact from "@/components/contact"
import Experience from "@/components/experience"
import Spectrum from "@/components/spectrum"
import Work from "@/components/work"

export default function Home() {
  return (
    <main id="main" className="home">
      <Work />
      <Experience />
      <About />
      <Spectrum />
      <Contact />
    </main>
  )
}
