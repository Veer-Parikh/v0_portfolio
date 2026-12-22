# Portfolio redesign: one room, one light

Approved by Veer on 2026-12-22, with one addition: "make it an out of the world portfolio website, with a lot of animations to wow the user, and they should be smooth."

## Intent

Veer's site should read as one finished product. It is for recruiters and engineers deciding whether to interview Veer. Its one job: show the work, then make it easy to write to them.

## The idea

Everything 3D on the site lives in one room, drawn by one persistent WebGL canvas that sits behind the page and survives navigation. Two kinds of real object live there:

- **Discs**: things Veer made (7 projects).
- **Passes**: places that let Veer in (6 roles).

They share one light and one set of physics. The pointer is the lamp. The only "special effect" is the one a real CD has: its rainbow. Type is quiet and does the talking. Because every movement is something a disc or a lanyard would really do (spin, roll, swing, open), a lot of motion still reads as one thing.

Rejected: keeping the dark particle map (each section stays its own world); a plain static redesign (coherent, but does not meet "wow").

## Must keep

- The 3D disc collection: jewel cases, printed discs, four arrangements, drag to browse, click to open, turn the case in your hand.
- The hanging ID cards: dark sleeve, photo, big title, barcode, coloured strap.

## Goes

Type-specimen intro, particle name and zoom map, request trace, boarding-pass role card, tool chest. Their facts move into the sections below.

## Page

Names are identical in the menu and the headings.

1. **Work.** Headline, one sentence, disc shelf, row of project names. Scrolling takes the discs out of their cases and rolls them past one at a time.
2. **Experience.** Six passes on a rack beside a list of six roles. Picking either selects both.
3. **About.** Short introduction, skills, education, recognition, beside a disc with the skills etched in its tracks.
4. **Contact.** Email in large type, links.

`/work/<slug>`: each project's own page. The case opens; the text sits beside it. Previous and next. Statically generated, own title, description and preview image.

## Look

| Token | Value | Use |
|---|---|---|
| ground | `#e6e9ed` | the room |
| ink | `#17191e` | text, buttons |
| soft | `#555b66` | secondary text |
| line | `#c6cbd3` | rules |
| night | `#08090b` | Contact only |

All other colour comes from the discs (each project has a room colour and an ink taken from its sleeve) and the straps.

Type: Instrument Sans for everything, width 84% at display sizes. Instrument Serif only for project names, on screen and on the objects. Sentence case. No eyebrows, no section numbers, no arrows on links, no mono.

## Motion

Scroll drives the story; the pointer drives the light; touch and drag drive the objects.

1. **Arrival.** The discs spiral in from far away, tumbling, and land in their cases; the lids close in a ripple.
2. **Shelf.** Drifts slowly. Hovering lifts a case and its neighbours make room. Drag has inertia. Four arrangements morph into each other.
3. **Unboxing.** On scroll the lids open and the discs leave their cases.
4. **Rolling tour.** One disc per project rolls in without slipping and rests upright. Its colour floods the room from the disc outward. Its name stands up behind it in 3D letters, and falls as the disc rolls away over it.
5. **Opening.** Choosing a project flies its case forward, opens the lid, floods the room. Drag turns the case. Previous and next swap cases.
6. **Passes.** Drop in on simulated ropes. They swing with the scroll, can be grabbed and thrown, and flip over when clicked.
7. **Skill disc.** Six text rings turn at different speeds; pointing at a skill group lights its ring.
8. **Through the hole.** The skill disc comes at the viewer until its centre hole swallows the screen, and beyond it is night.
9. **Rings.** In Contact the disc has become a planet's rings. Copying the email sends a pulse of light through them.

## Smoothness budget

Measured on Veer's own machine (Intel Iris Xe, 60 Hz, 1366x768):

- Full-page scroll: median frame 16.7 ms, 95th percentile at or under 17.5 ms.
- Nothing animates layout in the 3D stage; DOM moves by transform and opacity only.
- Textures are painted in slices and shaders compiled asynchronously before the arrival starts.
- Resolution drops automatically if frames run long.
- Rendering stops when the tab is hidden or nothing is moving.

## Without the 3D

The served HTML holds all content in a normal readable layout with still images of the discs and passes. That is what people get with reduced motion, no JavaScript, no WebGL or data saver. The 3D layout is added on top, and removed again if it fails to start.

## Facts (confirmed by Veer)

- MCX: Graduate Engineer Trainee, AI, 2026 to now. Must be on the résumé.
- Grade: 9.08 CGPA. SVKM EduConnect users: 5,000+. Project name: NexGate (was GateHub).
- SVKM Schools Project dates are unknown: show "5,000+ users" there, never an invented date.

## Not in scope

New claims about any project beyond the site and résumé, a CMS, analytics changes, deleting pre-existing unused code that this redesign does not replace.
