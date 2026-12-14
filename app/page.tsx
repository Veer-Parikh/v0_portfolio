import IndexHeader from "@/components/index-header"
import SpecimenLoader from "@/components/specimen-loader"
import Hero from "@/components/hero-constellation"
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
        <Contact />
      </main>
    </>
  )
}
