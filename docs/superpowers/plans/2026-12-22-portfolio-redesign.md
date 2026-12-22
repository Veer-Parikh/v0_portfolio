# Portfolio Redesign Implementation Plan

> **For agentic workers:** Executed natively in one session (Veer: "i just need you to make it"). Steps use checkbox (`- [ ]`) syntax for tracking. Do not commit: Veer has not asked for commits.

**Goal:** Rebuild the site as one persistent 3D room of discs and ID passes behind quiet typography.

**Architecture:** The root layout mounts one fixed canvas (`components/world.tsx`) that lazily loads `lib/world`. Pages are server-rendered DOM. DOM and world talk through a small store (`lib/stage.ts`). The inline head script adds `html.fx`; without it the page is a normal static layout.

**Tech Stack:** Next.js 16.3.7 App Router, three 0.187, plain CSS, `node --test`. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-22-portfolio-redesign-design.md`

## Global Constraints

- Tokens: ground `#e6e9ed`, ink `#17191e`, soft `#555b66`, line `#c6cbd3`, night `#08090b`.
- Instrument Sans everywhere; Instrument Serif only for project names.
- Sentence case; no eyebrows, section numbers, arrow glyphs on links, or mono.
- Facts: 9.08 CGPA, 5,000+ users, NexGate, MCX 2026 to now. Never print "10,000".
- Per-frame code reads no layout except `scrollY`; DOM moves by transform and opacity.
- 95th percentile frame at or under 17.5 ms on Iris Xe at 1366x768.

## Review Focus

1. Opening `/work/nexgate` directly, then Back to all work: the shelf must be there.
2. Reduced motion, no JavaScript, or WebGL failing after load: every section readable.
3. Clicking a second project while the first case is still opening: ends on the second.
4. Short or narrow windows (1366x600, 360x640): no text under the header or cut off.
5. Keyboard only: every project, role and link reachable, and focus is visible on stage.

## Files

| File | Responsibility |
|---|---|
| `lib/projects.ts` | 7 projects: slug, copy, tools, links, sleeve colours, room colours |
| `lib/data.ts` | profile, 6 roles, skills, education, recognition |
| `lib/stage.ts` | store: `getStage()`, `setStage(patch)`, `useStage(select)` |
| `lib/world/math.ts` | easing, damping, `dwell(p)`, scroll map |
| `lib/world/glsl.ts` | studio light, diffraction, colour helpers |
| `lib/world/materials.ts` | disc, glass, plastic, print, strap, metal, ink |
| `lib/world/art.ts` | canvas painting: labels, spines, inlays, inserts, passes, skill rings |
| `lib/world/ground.ts` | room colour, floods, shadows, hole |
| `lib/world/collection.ts` | cases, discs, arrangements, tour, opening |
| `lib/world/letters.ts`, `glyphs.ts` | standing 3D names; generated outlines |
| `lib/world/rope.ts`, `passes.ts` | rope physics; ID passes |
| `lib/world/record.ts` | skill disc, hole, rings |
| `lib/world/scroll.ts` | wheel smoothing, section measuring |
| `lib/world/index.ts` | renderer, loop, quality, routes |
| `components/*.tsx`, `*.css` | header, work, experience, about, contact, project page, world |
| `app/work/[slug]/page.tsx`, `app/not-found.tsx` | routes |
| `scripts/glyphs.mjs` | regenerates `glyphs.ts` from the font |
| `tests/*.test.ts` | pure logic and facts |

## Tasks

### Task 1: Facts and pure logic
- [ ] Tests: slugs unique; no file under `app components lib` prints "10,000" or "GateHub"; `dwell(i) === i` and `dwell` is monotonic; scroll map covers 0..1 with no gaps; a hanging rope settles within 2% of its length and never goes NaN after a violent throw.
- [ ] Implement `lib/projects.ts`, `lib/data.ts`, `lib/world/math.ts`, `lib/world/rope.ts`. Run `npm test`: all pass.

### Task 2: Shell
- [ ] Fonts through `next/font/local` as woff2; tokens; header; static layout for all sections; `html.fx` script; `lib/stage.ts`.
- [ ] Check: `next build` clean; served HTML contains every project, role, skill and link.

### Task 3: Room, light, collection
- [ ] `glsl`, `materials`, `art`, `ground`, `collection`, `scroll`, `index`, `components/world.tsx`.
- [ ] Check: arrival, shelf, hover, drag, four arrangements by screenshot at 1366x650 and 390x844.

### Task 4: Tour
- [ ] Unboxing, rolling track, floods, standing letters, captions.
- [ ] Check: screenshots at every station; frame times over a full scroll.

### Task 5: Project pages
- [ ] `/work/[slug]`, opening, turning, previous and next, back to where you came from, 404 with an empty case.
- [ ] Check: direct load, client navigation, browser back, interrupting an opening.

### Task 6: Passes
- [ ] Rope-hung passes, grab, throw, flip, rack selection both ways.

### Task 7: About, hole, Contact
- [ ] Skill rings, passage through the hole, planet rings, copy pulse.

### Task 8: Still images, previews, résumé
- [ ] Render stills and preview images from the real scene; résumé PDF with MCX, 9.08 CGPA, 5000+, NexGate.

### Task 9: Remove what was replaced
- [ ] Delete only the components, libs and CSS this redesign replaces; `tsc` and build clean.

### Task 10: Verify
- [ ] Frame times, desktop, mobile, reduced motion, no JS, keyboard, console errors, memory after 20 navigations.
