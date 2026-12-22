import type { MetadataRoute } from "next"
import { site } from "@/lib/content"
import { projects } from "@/lib/projects"

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: site.url, changeFrequency: "monthly", priority: 1 },
    ...projects.map((p) => ({ url: `${site.url}/work/${p.slug}`, changeFrequency: "yearly" as const, priority: 0.7 })),
  ]
}
