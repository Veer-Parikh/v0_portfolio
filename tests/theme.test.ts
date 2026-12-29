import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { runInNewContext } from "node:vm"
import { projects } from "../lib/projects.ts"
import { HOME, lampOn, NIGHT, page, rooms, straps } from "../lib/rooms.ts"
import { chooseTheme, themeFor, toSave, type Theme } from "../lib/theme.ts"

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
const luminance = (rgb: number[]) => {
  const [r, g, b] = rgb.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: number[], b: number[]) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
const both = ["light", "dark"] as const

test("what a visitor chose comes before what their computer is set to", () => {
  assert.equal(themeFor("light", "dark"), "light")
  assert.equal(themeFor("dark", "light"), "dark")
  for (const system of both) {
    assert.equal(themeFor(null, system), system)
    assert.equal(themeFor("purple", system), system, "something else left behind is ignored")
  }
})

test("the script that runs before the first paint picks the same theme", () => {
  const pick = (system: Theme, getItem: () => string | null) => {
    const root = { dataset: {} as { theme?: Theme } }
    const matchMedia = (q: string) => ({ matches: q === `(prefers-color-scheme: ${system})` })
    runInNewContext(chooseTheme, { document: { documentElement: root }, localStorage: { getItem }, matchMedia })
    return root.dataset.theme
  }
  for (const system of both) {
    for (const saved of [null, "light", "dark", "purple"]) assert.equal(pick(system, () => saved), themeFor(saved, system), `${saved} on ${system}`)
    const blocked = () => {
      throw new Error("This browser keeps nothing")
    }
    assert.equal(pick(system, blocked), system, "even where nothing can be saved")
  }
})

test("going back to what the computer is set to means following it again", () => {
  assert.equal(toSave("dark", "light"), "dark")
  assert.equal(toSave("light", "dark"), "light")
  for (const theme of both) assert.equal(toSave(theme, theme), null)
})

test("words can be read in every room, with the lights on and off", () => {
  const readable = (name: string, ink: string, wall: number[]) => {
    const ratio = contrast(channels(ink), wall)
    assert.ok(ratio >= 4.5, `${name}: ${ratio.toFixed(2)}:1`)
  }
  for (const theme of both) {
    for (const room of [HOME, NIGHT, ...rooms, ...straps]) readable(`${room.name}, ${theme}`, room[theme].ink, channels(room[theme].wall))
    readable(`quiet words, ${theme}`, page[theme].soft, channels(page[theme].ground))
  }
  // In the dark the wall is brightest where the lamp points.
  for (const room of [HOME, ...rooms, ...straps]) readable(`${room.name} under the lamp`, room.dark.ink, lampOn(channels(room.dark.wall)))
  readable("quiet words under the lamp", page.dark.soft, lampOn(channels(page.dark.ground)))
})

test("no room is bright with the lights off, and every disc still stands out from its wall", () => {
  for (const { name, dark } of straps) assert.ok(luminance(channels(dark.wall)) < 0.07, name)
  rooms.forEach(({ name, dark }, i) => {
    const wall = channels(dark.wall)
    assert.ok(luminance(wall) < 0.07, `${name} is too bright: ${luminance(wall).toFixed(3)}`)
    const apart = contrast(channels(projects[i].colors[0]), wall)
    assert.ok(apart >= 1.25, `${name}: its disc is ${apart.toFixed(2)}:1 against the wall`)
  })
})

test("every room is clearly darker with the lights off, even where the lamp points", () => {
  for (const { name, light, dark } of [HOME, ...rooms, ...straps]) {
    const [day, night] = [luminance(channels(light.wall)), luminance(lampOn(channels(dark.wall)))]
    assert.ok(night < day * 0.75, `${name}: ${night.toFixed(3)} at night against ${day.toFixed(3)} by day`)
  }
})

test("the page's colours are the room's", () => {
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8")
  for (const name of ["ground", "ink", "soft", "line"] as const) {
    assert.ok(css.includes(`--${name}: light-dark(${page.light[name]}, ${page.dark[name]});`), `--${name} is something else in globals.css`)
  }
  assert.ok(css.includes(`--night: ${NIGHT.dark.wall};`), "--night is something else in globals.css")
})
