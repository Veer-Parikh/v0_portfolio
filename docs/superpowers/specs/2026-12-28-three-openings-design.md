# Three openings, one at random

Asked for by Veer on 2026-12-28: "implement all three and any one random would appear on every site visit". It follows from "i need something even crazier for the website" before the projects, with the discs still flying into their cases.

## Intent

The site felt too short and did not engage the visitor. A visit now begins with a performance that says who Veer is and what they have done, and that answers the pointer. It ends where the site used to begin: the shelf, and the discs flying into their cases.

## What a visitor gets

Each load of the site picks one of three openings. All of them start and end the same way, so the site is one product whichever comes up:

1. **Title.** Veer's name alone in the middle of the room, in the same 3D letters, with what they do and a link that skips to the projects.
2. **The act**, driven by scrolling. One of the three below.
3. **The shelf.** The name stands up again in its usual place, still dark. The discs come out of the distance and drop into their cases exactly as before, and the first to land lights the name. The page holds still here for most of a screen, so that nobody scrolls past it.

### Into the grooves

The camera flies into the hole in the dot of the "i" in Parikh. Inside is a winding tunnel of 5,000 pieces of metal that light up as the visitor passes, one for each person using EduConnect. It slows down at four facts. At the end is a disc, and the room is on the other side of its hole.

The pointer steers and carries the light.

### 5,000 pieces

Each piece is a tiny disc. The name crumbles into them. They make a crowd (the people using EduConnect), then 40 stacks (the teams at Hackniche 3.0, with Veer's lit, second tallest), then one great disc, which spins off into the distance the real discs come from.

The pointer pushes them about.

### The player

The name falls over and a CD player builds itself, a part for each of the six groups of skills, with the skills written beside it. It closes up, spins, and its laser splits into a rainbow. Then the lid opens and the disc flies off into the distance.

Dragging turns it round.

## Approaches

- **One opening, chosen by Veer.** Simplest. Veer would rather have all three.
- **Three at random, each its own page or scene.** Rejected: three ways in and out to keep in step, and the plain page would need three versions.
- **Three acts on one stage (chosen).** The title, the length, the skip link and the hand-over to the shelf are shared. Only the middle differs. Only the chosen act is built, so the other two cost nothing.

## Rules

- The pick is made before the first paint, in the same inline script that settles the theme, so nothing flashes. The page itself stays static.
- It is random, but never the same one twice running, so a reload always shows something new. The last one is remembered in the visitor's browser and nowhere else.
- `?opening=grooves`, `?opening=pieces` or `?opening=player` shows a particular one.
- The disc arrival does not change by a single frame. It only starts later.
- Work in the menu goes to the shelf. It used to go to the first disc on the tour, but the shelf is no longer at the top.
- Scrolling back up plays everything backwards. The discs leave the way they came, and arrive again on the way down.
- Someone who arrives by a link to a section, or comes back from a project, does not have to sit through it. Going back from a project they opened directly lands on the shelf.
- Every fact comes from `lib/content.ts` and is one that Veer has confirmed. The exact number of discs in a stack means nothing: only which one is second does.
- With reduced motion, no WebGL or data saver there is no opening. The plain page has all of the same facts further down.
- Screen readers get the facts of the chosen opening as text.
- The same smoothness budget as the rest of the site: 60 Hz on Veer's own machine.

## Left for later

Fuller project pages, and the section where visitors can ask questions. Neither has been agreed yet.
