export const site = {
  url: "https://veerparikh.dev",
  name: "Veer Parikh",
  title: "Veer Parikh, AI engineer at MCX",
  description:
    "Veer Parikh is an AI engineer at MCX in Mumbai. See the projects, the roles and how to get in touch.",
}

/** What Veer does, as they put it. */
export const job = "AI engineer"
export const role = `${job} at MCX, Mumbai`

export const contact = {
  email: "parikhveer71@gmail.com",
  phone: "+91 98921 34759",
  phoneHref: "tel:+919892134759",
  resume: "/Veer-Parikh-Resume.pdf",
  github: "https://github.com/Veer-Parikh",
  linkedin: "https://www.linkedin.com/in/veer-parikh-811b6027a/",
}

export type Role = {
  id: string
  org: string
  title: string
  /** Shown beside the role and printed on the pass. */
  when: string
  note: string
  strap: string
  photo?: string
  /** Horizontal and vertical focus of the photo, 0 to 1. */
  focus?: [number, number]
}

/** Newest first. */
export const roles: Role[] = [
  {
    id: "mcx",
    org: "MCX",
    title: "Graduate Engineer Trainee, AI",
    when: "2026 to now",
    note: "My first full-time role, on the AI track at India’s largest commodity derivatives exchange.",
    strap: "#b4553a",
  },
  {
    id: "dj-unicode",
    org: "DJ Unicode",
    title: "Mentee, mentor, then head",
    when: "2023 to 2026",
    note: "Joined as a Node.js mentee, came back to mentor 8 juniors, and finished as Outhouse & Deployments Head.",
    strap: "#4a5fc1",
    photo: "/mentor.jpg",
    focus: [0.5, 0.52],
  },
  {
    id: "svkm",
    org: "SVKM Schools Project",
    title: "Backend lead",
    when: "5,000+ users",
    note: "Mentored the team and managed backend development for a live school management system used across SVKM schools.",
    strap: "#3f7467",
    photo: "/deployment.jpg",
    focus: [0.5, 0.42],
  },
  {
    id: "express-rupya",
    org: "Express Rupya",
    title: "Web development and scraping intern",
    when: "2024 to 2025",
    note: "Ran the company’s websites, built an attendance portal in React and Express, and automated data extraction.",
    strap: "#a07a2c",
  },
  {
    id: "branding-catalyst",
    org: "Branding Catalyst",
    title: "Backend development intern",
    when: "2024",
    note: "Owned the backend for two company projects in Node.js, Express and SQL, from APIs and sign-in to deployment.",
    strap: "#3b7f97",
  },
  {
    id: "djsce-acm",
    org: "DJSCE ACM",
    title: "Creatives co-committee",
    when: "2023 to 2024",
    note: "Designed print and digital creatives for events, and helped organise a 24-hour hackathon with a ₹1.5L prize pool.",
    strap: "#8a5a86",
    photo: "/cocom.jpg",
    focus: [0.5, 0.45],
  },
]

/** The order in which Experience tells them: the oldest first, each a ribbon with its card. */
export const journey = ["djsce-acm", "dj-unicode", "branding-catalyst", "express-rupya", "svkm", "mcx"].map((id) => roles.findIndex((r) => r.id === id))
export const woven = "Everything I did before is woven into the one I wear now."

export const introduction =
  "I’m an AI engineer at MCX. For the last few years I’ve built APIs, microservices and data pipelines that real people depend on, and I now bring that same systems thinking to AI."

/** Each group is a line in the list and a track on the skill disc. */
export const skills = [
  {
    group: "AI",
    items: ["LangChain", "RAG pipelines", "Prompt engineering", "AI agents", "Vector databases", "Hugging Face", "NLP"],
  },
  { group: "Backend", items: ["Node.js", "Express", "Fastify", "Prisma", "Mongoose", "Socket.IO"] },
  { group: "Databases", items: ["MongoDB", "PostgreSQL", "MySQL", "Supabase", "Neon", "Firebase"] },
  { group: "Data", items: ["NumPy", "Pandas", "Matplotlib", "Jupyter", "Selenium", "BeautifulSoup"] },
  { group: "Frontend", items: ["React", "Next.js", "Tailwind CSS", "shadcn/ui", "Material UI"] },
  { group: "Languages", items: ["Python", "TypeScript", "JavaScript", "Java"] },
]

export const education = {
  degree: "B.Tech in Computer Science, 9.08 CGPA",
  place: "D.J. Sanghvi College of Engineering, 2022 to 2026",
}

export const recognition = [
  {
    title: "Oracle Cloud Infrastructure 2025 Certified Developer Professional",
    href: "https://catalog-education.oracle.com/ords/certview/sharebadge?id=E7BDBE51F3BA8B8B69F3F840D30F99541965C61424C4705DCA7850054C325797",
  },
  {
    title: "Second of 40 teams at Hackniche 3.0, web and app track",
    href: "https://drive.google.com/file/d/1YYO_ELOZqzIv4xnp0iLyxRaFlFSAFCSR/view?usp=sharing",
  },
]

/** What an opening stops to say, each in a large line and a small one. */
export const highlights = {
  job: ["AI engineer", "at MCX, Mumbai"],
  users: ["5,000+ people", "use SVKM EduConnect"],
  second: ["Second of 40 teams", "at Hackniche 3.0"],
  certified: ["Oracle certified", "cloud developer, 2025"],
} as const

/** The part that each group of skills is in the CD player, from the top down. */
export const parts = [
  { group: "Frontend", part: "the lid" },
  { group: "Data", part: "the disc" },
  { group: "AI", part: "the laser" },
  { group: "Backend", part: "the motor" },
  { group: "Databases", part: "the memory" },
  { group: "Languages", part: "the housing" },
] as const
