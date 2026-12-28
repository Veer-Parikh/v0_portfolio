import type { Metadata } from "next"
import { notFound } from "next/navigation"
import ProjectView from "@/components/project"
import { projectBySlug, projects } from "@/lib/projects"

type Props = { params: Promise<{ slug: string }> }

export const dynamicParams = false
export const generateStaticParams = () => projects.map(({ slug }) => ({ slug }))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const project = projects[projectBySlug((await params).slug)]
  if (!project) return {}
  const url = `/work/${project.slug}`
  return {
    title: project.title,
    description: project.summary,
    alternates: { canonical: url },
    openGraph: {
      title: `${project.title}, by Veer Parikh`,
      description: project.summary,
      type: "article",
      url,
      images: [{ url: `/previews/${project.slug}.jpg`, width: 1200, height: 630, alt: `${project.title} on Veer Parikh’s portfolio` }],
    },
  }
}

export default async function ProjectPage({ params }: Props) {
  const index = projectBySlug((await params).slug)
  if (index < 0) notFound()
  return <ProjectView index={index} />
}
