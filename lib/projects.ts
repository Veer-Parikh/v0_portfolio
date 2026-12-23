export type Project = {
  slug: string
  title: string
  /** Where the big standing name breaks onto a second line. */
  lines: string[]
  /** Two or three words for the row of names. */
  kind: string
  /** Printed on the disc and spine. */
  category: string
  summary: string
  does: string[]
  tools: string[]
  art: string
  site?: string
  /** Sleeve palette: disc, artwork, highlight. */
  colors: [string, string, string]
  /** Colour of the room while this disc is out, and the ink that reads on it. */
  room: string
  ink: string
  /** The same with the lights off. */
  dark: { wall: string; ink: string }
  link?: { href: string; label: string }
}

export const projects: Project[] = [
  {
    slug: "educonnect",
    title: "SVKM EduConnect",
    lines: ["SVKM", "EduConnect"],
    kind: "School platform",
    category: "Education infrastructure",
    summary:
      "I led backend development for a school platform used by more than 5,000 students and teachers across SVKM schools.",
    does: [
      "Announcements, timetables and attendance",
      "Groups and communities for teachers and students",
      "Leave requests and appointments",
    ],
    tools: ["Node.js", "Express", "MongoDB", "Flutter"],
    art: "/sleeves/1.svg",
    site: "/educonnect.jpeg",
    colors: ["#17274e", "#9cc9ff", "#e8f1ff"],
    room: "#9cc9ff",
    ink: "#17274e",
    dark: { wall: "#0a112c", ink: "#9cc9ff" },
  },
  {
    slug: "floodsight",
    title: "FloodSight",
    lines: ["FloodSight"],
    kind: "Flood mapping",
    category: "Earth observation",
    summary:
      "A satellite imagery research project that maps floodwater, permanent water and dry land. I’m studying how well a U-Net transfers to flood events it has never seen.",
    does: [
      "Separates floodwater from permanent water and dry land",
      "Works with the Sen1Floods11 satellite dataset",
      "Tests the model on floods it was never shown",
    ],
    tools: ["U-Net", "Remote sensing", "Sen1Floods11"],
    art: "/sleeves/2.svg",
    colors: ["#b5c5af", "#1e4637", "#d9e4b8"],
    room: "#1e4637",
    ink: "#d9e4b8",
    dark: { wall: "#0c2018", ink: "#d9e4b8" },
  },
  {
    slug: "ims",
    title: "IMS",
    lines: ["IMS"],
    kind: "Inventory with AI",
    category: "Inventory intelligence",
    summary:
      "An AI-assisted inventory management system built for Hackniche 3.0. Our team placed second in the web and app track.",
    does: [
      "Tracks inventory and sales, and emails the owner before stock runs out",
      "Reads barcodes to handle bulk orders together",
      "Uses Gemini to find and predict trends",
    ],
    tools: ["React", "Node.js", "MongoDB", "Prisma", "Gemini"],
    art: "/sleeves/3.svg",
    site: "/sleeves/stockpilot.png",
    colors: ["#ff744a", "#492420", "#ffcf9a"],
    room: "#ffcf9a",
    ink: "#492420",
    dark: { wall: "#2c1210", ink: "#ffcf9a" },
    link: { href: "https://codeblooded-hackniche3.vercel.app/", label: "Open the live demo" },
  },
  {
    slug: "nexgate",
    title: "NexGate",
    lines: ["NexGate"],
    kind: "Gated communities",
    category: "Community operations",
    summary:
      "A gated-community app that connects residents, guards and service partners. Issue a gate pass, approve a visitor or track a service booking from one place.",
    does: [
      "Visitor checks and approvals at the gate",
      "Bookings for services such as plumbing and laundry",
      "Online meetings and maintenance payments",
    ],
    tools: ["Next.js", "TypeScript", "React"],
    art: "/sleeves/4.svg",
    site: "/sleeves/nexgate.png",
    colors: ["#c1adf1", "#372464", "#ffe6ff"],
    room: "#372464",
    ink: "#ffe6ff",
    dark: { wall: "#190e32", ink: "#ffe6ff" },
    link: { href: "https://github.com/Veer-Parikh/NexGate", label: "View source on GitHub" },
  },
  {
    slug: "educare",
    title: "EduCare",
    lines: ["EduCare"],
    kind: "Classroom tutor",
    category: "Applied AI for learning",
    summary:
      "A classroom workspace with a tutor that cites class materials, spaced-repetition flashcards and quizzes that help students practise their weak spots.",
    does: [
      "A tutor that cites the class materials it answers from",
      "Flashcards timed by spaced repetition",
      "Quizzes aimed at each student’s weak spots",
    ],
    tools: ["Gemini", "FSRS", "Next.js"],
    art: "/sleeves/5.svg",
    site: "/sleeves/educare.png",
    colors: ["#e9c76e", "#543e22", "#fff0ab"],
    room: "#fff0ab",
    ink: "#543e22",
    dark: { wall: "#2a1e0c", ink: "#fff0ab" },
    link: { href: "https://github.com/Veer-Parikh/Educare", label: "View source on GitHub" },
  },
  {
    slug: "mindlink",
    title: "MindLink",
    lines: ["MindLink"],
    kind: "Live code editor",
    category: "Collaborative tools",
    summary:
      "A live code editor where teammates work in the same files, follow each other’s cursors and scrub through a timeline to replay or restore changes.",
    does: [
      "Edits appear for everyone in the file as they are typed",
      "Follow a teammate’s cursor",
      "Replay or restore any change from the timeline",
    ],
    tools: ["Yjs", "Monaco", "Socket.IO"],
    art: "/sleeves/6.svg",
    colors: ["#952f54", "#ffb5be", "#ffe7df"],
    room: "#ffb5be",
    ink: "#7a1f41",
    dark: { wall: "#330c1f", ink: "#ffb5be" },
    link: { href: "https://github.com/Veer-Parikh/MindLink", label: "View source on GitHub" },
  },
  {
    slug: "websec-advisor",
    title: "WebSec Advisor",
    lines: ["WebSec", "Advisor"],
    kind: "Security answers",
    category: "Security knowledge",
    summary:
      "A retrieval-based assistant that answers web security questions from OWASP guides and uploaded documents, with citations back to the source.",
    does: [
      "Answers from the OWASP guides",
      "Reads documents you upload",
      "Points every answer back to its source",
    ],
    tools: ["Python", "Pinecone", "Gemini"],
    art: "/sleeves/7.svg",
    colors: ["#163b41", "#79dfc8", "#bcf5f1"],
    room: "#79dfc8",
    ink: "#163b41",
    dark: { wall: "#071d21", ink: "#79dfc8" },
    link: { href: "https://github.com/Veer-Parikh/WebSec-Advisor", label: "View source on GitHub" },
  },
]

export const projectBySlug = (slug: string) => projects.findIndex((p) => p.slug === slug)
