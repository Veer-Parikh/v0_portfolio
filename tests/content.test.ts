import assert from "node:assert/strict"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"
import { introduction, role, roles, site, skills } from "../lib/content.ts"
import { projects } from "../lib/projects.ts"
import { readSleeve } from "../lib/world/sleeve.ts"

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

test("every project has its own address and readable colours", () => {
  assert.equal(projects.length, 7)
  assert.equal(new Set(projects.map((p) => p.slug)).size, 7)
  for (const p of projects) {
    assert.match(p.slug, /^[a-z0-9-]+$/)
    assert.equal(p.lines.join(" "), p.title)
    assert.ok(contrast(p.room, p.ink) >= 4.5, `${p.title}: ${contrast(p.room, p.ink).toFixed(2)}:1`)
    for (const file of [p.art, p.site]) if (file) assert.ok(existsSync("public" + file), file)
  }
})

test("the facts Veer confirmed are the ones on the site", () => {
  const educonnect = projects.find((p) => p.slug === "educonnect")!
  assert.match(educonnect.summary, /5,000/)
  assert.equal(roles[0].org, "MCX")
  assert.equal(roles.length, 6)
  assert.equal(skills.flatMap((g) => g.items).length, 34)

  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(join(dir, e.name)) : /\.(tsx?|css)$/.test(e.name) ? [join(dir, e.name)] : [],
    )
  for (const file of ["app", "components", "lib"].flatMap(walk)) {
    const text = readFileSync(file, "utf8")
    assert.ok(!/10,000|GateHub|8\.9 ?(SGPA|CGPA)/.test(text), `${file} still has an old fact`)
  }
})

test("Veer is introduced as an AI engineer at MCX, and as nothing else", () => {
  assert.equal(role, "AI engineer at MCX, Mumbai")
  for (const text of [site.title, site.description, introduction]) {
    assert.match(text, /\ban? AI engineer at MCX|, AI engineer at MCX/)
    assert.doesNotMatch(text, /backend/i)
  }
})

test("every sleeve can be drawn on its disc", () => {
  for (const p of projects) {
    const sleeve = readSleeve(readFileSync("public" + p.art, "utf8"))
    assert.ok(sleeve.d.length > 200, p.title)
    assert.match(sleeve.color, /^#[0-9a-f]{6}$/i)
    assert.ok(contrast(p.colors[0], sleeve.color) >= 1.7, `${p.title}: art barely shows on its disc`)
  }
})
