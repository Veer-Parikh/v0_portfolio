# One lanyard

Agreed by Veer on 2026-12-29. With everything else live, Experience was the one part that "doesnt feel amazing yet". A film of this idea was shown ("okayy the entire video looks good"), then four more endings, of which Veer picked "The little disc".

## Intent

Experience used to run from the newest role to the oldest, with six screens that looked alike, so it had no high point. Now it is one journey that builds up to MCX: every role Veer had is a ribbon, and the ribbons of the first five are what the last one is made of.

## What a visitor gets

1. **Six ribbons, oldest first.** DJSCE ACM, DJ Unicode, Branding Catalyst, Express Rupya, SVKM Schools Project, MCX. The ribbon of a role comes in close to the reader with its name woven into it, and its ID card hangs from it. The room takes the colour of the strap.
2. **They stay together.** Each ribbon goes on from its card and joins the others behind the next ones.
3. **The weave.** After the fifth card the reader comes close: the five ribbons braid, lie down side by side and turn, thread by thread, into the MCX ribbon. "Everything I did before is woven into the one I wear now."
4. **MCX.** The last card, on the ribbon made of the others.
5. **The little disc.** Every card has a small foil disc on it. The one on the MCX card comes off, turns over on its way to the reader and grows until it is the skill disc of About. The ribbons are pulled up and away, and the lights go back to normal.

The cards can still be grabbed, thrown and turned over, and the ribbon gives when one is pulled. A small list of all six roles stays on screen, so that nobody has to scroll through five of them to get to one.

## Approaches

- **Keep the building of floors and polish it.** The least work, but what was missing was a story, not detail.
- **The lanyard, with the reader travelling along it (chosen).** The cards Veer loves stay the main thing, and the order of the roles finally means something.
- **Endings that were shown and not picked:** all six cards small in a row, the ribbons winding into the rings of the disc, the card turning over to become the room, the MCX building rising (it would have given away the middle of the night city).

## Rules

- The words of a role can always be read: they keep clear of its card, and nothing bright passes behind them.
- Only facts that are on the site already. Veer has not given dates for the SVKM Schools Project, so it says "5,000+ users" and stands just before MCX.
- Without the lanyard (still loading, or it failed) the words are there, and the skill disc comes in from the side as it used to.
- The plain page has the same roles in the same order, with a picture of every card and one of the weave.
- Works with the lights on and off, by touch, and from the keyboard.
- Same smoothness budget: 60 Hz on Veer's own machine.
- The building of floors goes, with its code, its pictures and its tests. It is still in the history (`ab06c77`).

## How it is built

- `lib/world/lanyard/plan.ts`: where every ribbon runs, as plain numbers, and the way the reader goes along them.
- `lib/world/lanyard/satin.ts`: what the ribbons are made of: threads that shine across, woven names, and the change of colour thread by thread.
- `lib/world/lanyard/lanyard.ts`: ribbons, cards and their shadows. The camera of the room stays where it is; the lanyard is moved past it instead, so that everything else in the room is left alone.
- `lib/world/rope.ts` (as before) swings the cards. The ribbon follows its clip.
- `lib/world/record.ts`: the skill disc can start from the disc on a card.
- `lib/content.ts`: `journey`, the order in which the roles are told. `roles` itself stays newest first.
- `lib/rooms.ts`: a room for every strap.
- `tests/lanyard.test.ts`: the stops, the order, that ribbons never jump, that each hangs its card, and that the disc leaves the card and lands exactly in its place.
