# Split the light

Agreed on 2026-12-29 ("yes build them both", with the night city). Asked for by Veer on 2026-12-28: "plan something out for the next part after that - the part of about section mentioning my tech stack - lets find something extremely creative and beautiful to look - should be very very impressive".

## Intent

A disc splits white light into its colours. That is the first thing anyone notices about a CD, and nothing on the site has made a moment of it yet. The tech stack is 34 names in six groups. So: one beam of white light hits the skill disc, and what comes off it is the stack.

It also fixes what is wrong today. The names are printed on the disc in small rings, and beside it in a list. Neither says where any of it was used.

## What a visitor gets

1. **The introduction, as now.** The text on the left, the disc on the right, with education and recognition under the introduction.
2. **The lights go down.** The disc moves to the left and turns side on. A thin beam of white light comes from the top of the page and lands on it.
3. **The split.** The beam comes off the disc as 34 rays, still white at first, then opening into the whole spectrum. Every ray ends in the name of a tool.
4. **Group by group.** Scrolling turns the disc. The fan swings, and one colour at a time opens wide with its names set large: AI in red, Backend in orange, Databases in yellow, Data in green, Frontend in blue, Languages in violet. The other rays close up and dim, but stay in the picture.
5. **Where it was used.** A tool that is in one of the projects has the project's name after it, and that is a link to the project.
6. **One ray.** Pointing at a name, tapping it or reaching it with the keyboard dims all the others.
7. **Back to white.** The rays fold into one white beam, the disc turns to face the visitor, and they go through its hole into Contact exactly as they do now.

On a phone the disc is at the top, the rays come down from it, and the names of the open group are level, one under the other, with the projects beneath each.

## Approaches

- **Split the light (recommended).** Belongs to the disc that is already there, explains itself without a word, and is the brightest thing on the site right before its darkest page. Its risk is legibility, which is why one group opens at a time.
- **A stack of glass plates.** Six sheets float apart, and one request drops through them, lighting up the tools it needs on the way. It explains how the parts work together, but the CD player opening already takes the stack apart in layers, and it would mean making up a request.
- **An instrument.** 34 strings to run the pointer across, each with a note. Fun to play with, but the best of it is the sound, and most visitors will have theirs off.

## Rules

- Projects come only from the tools listed in `lib/projects.ts`. Ten of the 34 tools have one: Node.js, Express, MongoDB, Prisma, Socket.IO, React, Next.js, TypeScript, Python, and vector databases (Pinecone, in WebSec Advisor). The rest end at their name. All rays in a group are equally bright, so that nothing looks like a score.
- The disc stays the same disc, and the passage through its hole stays.
- Nothing flashes. The light grows and fades, and never covers the page.
- In light mode the room goes dark for this part and stays dark, since Contact is dark already. In dark mode it is dark to begin with.
- The list stays in the page for screen readers, search engines and the plain page, which also gets a picture of the full spectrum.
- Names are real text, so they can be reached with the keyboard.
- Same smoothness budget: 60 Hz on Veer's own machine.

## How it would be built

- A new `lib/world/spectrum.ts`: 34 thin strips that add their light to the picture, a soft haze behind them, and dust that only shows where there is light. The mock-up works out every ray for every pixel, which is too much for a phone. Strips only cost what they cover.
- `lib/world/record.ts`: the disc gets a place to stand side on, and takes its colours from where the beam is.
- `lib/world/math.ts` and `page.ts`: a held screen of its own after About, just under five screens long, with one stop for each group. As a section of its own it is also held on phones, where About itself scrolls.
- `lib/world/fan.ts`: where every ray points and every name stands. The room draws the rays from it and the page places the names, so the two cannot come apart.
- `components/spectrum.tsx`: the groups move out of About's text into their own list, whose names follow the ends of the rays. They are moved and scaled only, so the page never has to be laid out again.
- Tests for the angles (every name on the page at every stop, none on top of another in the open group), and for every project named against `lib/projects.ts`.

## Found on the way

Gemini is in three projects (IMS, EduCare and WebSec Advisor) but not in the list of skills. It would be a good eighth name under AI, if Veer agrees.
