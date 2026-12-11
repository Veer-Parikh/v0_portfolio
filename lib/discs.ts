export type Release = {
  art: string
  site?: string
  title: string
  category: string
  summary: string
  tools: string[]
  colors: [string, string, string]
  url?: string
  linkLabel?: string
}

export const releases: Release[] = [
  {
    art: "/sleeves/1.svg",
    site: "/educonnect.jpeg",
    title: "SVKM EduConnect",
    category: "Education infrastructure",
    summary:
      "I led backend development for a school platform used by more than 10,000 students and teachers across SVKM schools.",
    tools: ["Node.js", "Express", "MongoDB"],
    colors: ["#17274e", "#9cc9ff", "#e8f1ff"],
  },
  {
    art: "/sleeves/2.svg",
    title: "FloodSight",
    category: "Earth observation",
    summary:
      "A satellite imagery research project that maps floodwater, permanent water and dry land. I’m studying how well a U-Net transfers to flood events it has never seen.",
    tools: ["U-Net", "Remote sensing", "Sen1Floods11"],
    colors: ["#b5c5af", "#1e4637", "#d9e4b8"],
  },
  {
    art: "/sleeves/3.svg",
    site: "/sleeves/stockpilot.png",
    title: "IMS",
    category: "Inventory intelligence",
    summary:
      "An AI-assisted inventory management system built for Hackniche 3.0. Our team placed second in the web and app track.",
    tools: ["React", "Node.js", "Gemini"],
    colors: ["#ff744a", "#492420", "#ffcf9a"],
    url: "https://codeblooded-hackniche3.vercel.app/",
    linkLabel: "Live demo",
  },
  {
    art: "/sleeves/4.svg",
    site: "/sleeves/nexgate.png",
    title: "NexGate",
    category: "Community operations",
    summary:
      "A gated-community app that connects residents, guards and service partners. Issue a gate pass, approve a visitor or track a service booking from one place.",
    tools: ["Next.js", "TypeScript", "React"],
    colors: ["#c1adf1", "#372464", "#ffe6ff"],
    url: "https://github.com/Veer-Parikh/NexGate",
  },
  {
    art: "/sleeves/5.svg",
    site: "/sleeves/educare.png",
    title: "EduCare",
    category: "Applied AI for learning",
    summary:
      "A classroom workspace with a tutor that cites class materials, spaced-repetition flashcards and quizzes that help students practise their weak spots.",
    tools: ["Gemini", "FSRS", "Next.js"],
    colors: ["#e9c76e", "#543e22", "#fff0ab"],
    url: "https://github.com/Veer-Parikh/Educare",
  },
  {
    art: "/sleeves/6.svg",
    title: "MindLink",
    category: "Collaborative tools",
    summary:
      "A live code editor where teammates work in the same files, follow each other’s cursors and scrub through a timeline to replay or restore changes.",
    tools: ["Yjs", "Monaco", "Socket.IO"],
    colors: ["#952f54", "#ffb5be", "#ffe7df"],
    url: "https://github.com/Veer-Parikh/MindLink",
  },
  {
    art: "/sleeves/7.svg",
    title: "WebSec Advisor",
    category: "Security knowledge",
    summary:
      "A retrieval-based assistant that answers web security questions from OWASP guides and uploaded documents, with citations back to the source.",
    tools: ["Python", "Pinecone", "Gemini"],
    colors: ["#163b41", "#79dfc8", "#bcf5f1"],
    url: "https://github.com/Veer-Parikh/WebSec-Advisor",
  },
]
