# The night city

Agreed by Veer on 2026-12-29, together with "Split the light": "yes build them both". The offer was: "The site would end on a small city standing on the disc, with the school, the flooded valley, the gated town and your office building. Places the visitor has opened have their lights on, and the dark ones invite them back."

## Intent

Contact is the last thing a visitor sees, and the plainest. It is also the only place where everything on the site can be seen at once. So the site ends by showing all of it, and which parts of it this visitor has not been to yet.

## What a visitor gets

1. **Seen through the hole.** The light has folded back to white and the disc comes closer. Through its hole there is something small and bright far below: a city at night, from straight above.
2. **Down into it.** Passing through the hole, the city tips over from a map into a skyline. It stands on a disc of its own, a black mirror, so all of its lights are there twice.
3. **Eight places.** One for each project, and the office from Experience. Each is a building that could belong to no other: a school with a clock, a valley with a river, a warehouse with a barcode for a front, a walled estate, a library under an open book, a tower with code for windows, a vault in the shape of a padlock, and an office with a colour for each floor.
   In the middle of them, standing in the hole of the disc, is MCX (asked for by Veer the same day: "at the center of the disc ... also add a building of MCX ? and ofc keep the mcx logo"). It is modelled on photos of Exchange Square in Andheri: dark glass between pale bands, a blue band over a lit lobby. The logo is on all four sides, in its own blue and red. It is always lit, since that is where Veer works now, and it is not one of the eight to find. It leads to the MCX role in Experience.
4. **Lights where you have been.** A place is lit once its project has been opened, and the office once Experience has been seen. The rest is dark but for the moon. One line says how many are lit: under the city on phones, at the bottom left on wider windows.
5. **Going back.** Every place has its name, which is a link to it. Pointing at a dark one turns on a few of its windows.
6. **All of them lit.** The disc under the city lights up in its colours.

The disc turns slowly, and can be turned by hand. The tracks of the disc are its roads, with cars on them.

## Approaches

- **The worlds themselves, made small.** The most faithful, but seven worlds with shadows of their own are far too much to draw at once, and their shapes do not read at the size of a thumb.
- **A picture that is lit in parts.** Cheap and sharp, but it cannot be flown into or turned, and everything else here can.
- **New models, made for the night (chosen).** Simple shapes that are mostly drawn by their windows. All of the city is a few things drawn many times over.

## Rules

- The mail address stays the largest thing on the page and can always be read. The city is below and beside it, never behind the words.
- What has been visited is kept in the visitor's own browser only, and nothing is sent anywhere.
- Only the eight places have names. The houses between them are there for company, and claim nothing.
- The clock on the school shows the visitor's own time, as it does in its own world.
- The code is fetched while Experience is on screen and built a little at a time. Without it, Contact is the words under the stars.
- The plain page keeps the words, with a picture of the city.
- Same smoothness budget: 60 Hz on Veer's own machine.

## How it is built

- `lib/world/city/plan.ts`: where everything stands, and its shapes, as one list of corners.
- `lib/world/city/city.ts`: draws that list twice, once upside down for the mirror. Windows, street lamps and cars are worked out while drawing, so no pictures have to be loaded for them.
- `lib/world/city/names.ts`: which names have room. The ones in front come first, and none may cover the words.
- `lib/places.ts`: the eight places, and what has been visited.
- `components/contact.tsx`: the names are real links, so they can be reached with the keyboard.
- `tests/city.test.ts`: the roads stay free, nothing hangs over the edge, no name covers another, and the city fits the hole it is seen through.
