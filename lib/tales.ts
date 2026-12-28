/** What each project does, told in three parts. The room acts them out beside the words. */
export type Telling = { title: string; text: string }

/** In the same order as the projects. */
export const tales: { parts: [Telling, Telling, Telling]; note?: string }[] = [
  {
    parts: [
      { title: "One notice, every classroom", text: "An announcement is written once and reaches everyone it is meant for. Timetables and attendance live in the same app." },
      { title: "Groups and communities", text: "Teachers and students can gather beyond their own classroom." },
      { title: "Leave without the paperwork", text: "A request goes to the school and the answer comes back in the app. Appointments work the same way." },
    ],
  },
  {
    parts: [
      { title: "Flood, river or dry land", text: "A U-Net reads radar and optical satellite images and sorts every pixel: floodwater in orange, water that is always there in blue, and dry land." },
      { title: "Radar sees through cloud", text: "Clouds hide a flood from an ordinary camera. Radar gets through them, and calm water shows up dark because it reflects the signal away." },
      { title: "Tested on floods it never saw", text: "Kept out of training, a flood in Bolivia scored 0.845 out of 1 for overlap with the real one. A flood in Spain scored 0.048. Finding out why is the research. Stripes mark dry land taken for water." },
    ],
    note: "The valleys here are made up. The satellite images are not mine to share.",
  },
  {
    parts: [
      { title: "It writes before the shelf is empty", text: "Stock and sales are tracked together. When something is running low, the owner gets an email." },
      { title: "One scan for a bulk order", text: "Barcodes are read straight in, so a bulk order is handled together instead of item by item." },
      { title: "A look past today", text: "Gemini goes through what has sold to find trends and predict what comes next." },
    ],
  },
  {
    parts: [
      { title: "The gate asks first", text: "A visitor arrives, the resident approves or declines, and the guard sees the answer." },
      { title: "Help comes to the door", text: "Residents book services such as plumbing and laundry, and follow each booking." },
      { title: "Everyone in one meeting", text: "Meetings happen online, and maintenance is paid in the same app." },
    ],
  },
  {
    parts: [
      { title: "Every answer shows its page", text: "The tutor answers from the class’s own materials and cites the part it used." },
      { title: "Cards come back just in time", text: "Flashcards use FSRS, a method of spaced repetition. Each time a card is remembered, the wait before it returns gets longer. Here every tile is a day." },
      { title: "Practice where it is needed", text: "Quizzes aim at each student’s weak spots." },
    ],
  },
  {
    parts: [
      { title: "Everyone types in one file", text: "Each edit appears for everyone as it is typed. Yjs keeps all the copies the same." },
      { title: "Follow a teammate’s cursor", text: "Pick someone, and your view goes wherever they go in the code." },
      { title: "Go back to any moment", text: "The timeline replays how the file was written, and any change can be restored." },
    ],
  },
  {
    parts: [
      { title: "Answers from the OWASP guides", text: "A question is matched with the passages that fit it best, and the answer is written from those." },
      { title: "Bring your own documents", text: "Upload one, and it is searched along with the guides." },
      { title: "Every answer points back", text: "Citations lead from the answer to its source, so it can be checked." },
    ],
  },
]
