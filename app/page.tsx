import About from "@/components/about"
import Contact from "@/components/contact"
import Experience from "@/components/experience"
import Work from "@/components/work"

export default function Home() {
  return (
    <main id="main" className="home">
      <Work />
      <Experience />
      <About />
      <Contact />
    </main>
  )
}
