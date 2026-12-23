import assert from "node:assert/strict"
import { beforeEach, mock, test } from "node:test"
import { arrived, heading, move, stay } from "../lib/moves.ts"
import { getStage, setStage } from "../lib/stage.ts"

/*
 * Just enough of a browser to change page in: an address, and the class that hides the text.
 * The router notes where it is sent, and the page only changes when a test says it has loaded.
 */
const classes = new Set<string>()
const classList = { toggle: (name: string, on: boolean) => (on ? classes.add(name) : classes.delete(name)) }
const location = { pathname: "" }
Object.assign(globalThis, { location, document: { documentElement: { classList } } })

const sent: string[] = []
const go = (href: string, patch: Parameters<typeof move>[1] = {}) => move(href, patch, () => sent.push(href))
const wait = (ms: number) => mock.timers.tick(ms)
const load = (path: string) => {
  location.pathname = path
  arrived()
}
const text = () => (classes.has("leaving") ? "hidden" : "shown")
const asked = () => ({ opening: getStage().opening, returning: getStage().returning })
const nothing = { opening: null, returning: false }

mock.timers.enable({ apis: ["setTimeout"] })
beforeEach(() => {
  wait(1000)
  sent.length = 0
  load("/work/a")
  setStage({ live: true })
})

test("the text leaves before the page changes, and the new page shows its own", () => {
  go("/work/b", { opening: 1 })
  assert.equal(text(), "hidden")
  assert.deepEqual(asked(), { opening: 1, returning: false }, "the case starts opening at once")
  assert.deepEqual(sent, [])
  wait(220)
  assert.deepEqual(sent, ["/work/b"])
  load("/work/b")
  assert.equal(text(), "shown")
  assert.deepEqual(asked(), nothing)
})

test("the room sets off for home at once if it knows the way, and otherwise when the page is here", () => {
  const project = { kind: "project", index: 0 } as const
  go("/", { returning: true })
  assert.deepEqual(heading(project, true), { kind: "home" })
  assert.deepEqual(heading(project, false), project, "it has not seen where the name and the shelf go")
  load("/")
  assert.deepEqual(heading({ kind: "home" }, false), { kind: "home" })
})

test("the room sets off for a project at once, and there is always a way to that", () => {
  go("/work/b", { opening: 1 })
  assert.deepEqual(heading({ kind: "home" }, false), { kind: "project", index: 1 })
})

test("turning back before the page has changed brings its text back", () => {
  go("/work/b", { opening: 1 })
  wait(120)
  go("/work/a", { opening: 0 })
  assert.equal(text(), "shown")
  assert.deepEqual(asked(), nothing)
  wait(1000)
  assert.deepEqual(sent, [], "there is nowhere to go")
})

test("closing a project just after opening it leaves nothing half open", () => {
  load("/")
  go("/work/c", { opening: 2 })
  wait(120)
  go("/", { returning: true })
  assert.equal(text(), "shown")
  assert.deepEqual(asked(), nothing)
})

test("going home forgets a project that was still being opened", () => {
  go("/work/b", { opening: 1 })
  wait(120)
  go("/", { returning: true })
  assert.deepEqual(asked(), { opening: null, returning: true })
  wait(1000)
  assert.deepEqual(sent, ["/"])
})

test("the browser's Back wins over a move that has not gone through", () => {
  go("/work/b", { opening: 1 })
  wait(90)
  stay()
  load("/")
  wait(1000)
  assert.deepEqual(sent, [])
  assert.equal(text(), "shown")
})

test("a page that loads after the reader has asked for another is passed over", () => {
  go("/work/b", { opening: 1 })
  wait(220)
  go("/work/c", { opening: 2 })
  load("/work/b")
  assert.equal(text(), "hidden", "it is on its way out already")
  assert.deepEqual(asked(), { opening: 2, returning: false })
  wait(220)
  assert.deepEqual(sent, ["/work/b", "/work/c"])
  load("/work/c")
  assert.equal(text(), "shown")
  assert.deepEqual(asked(), nothing)
})

test("turning back from a page that is slow to load brings the text back", () => {
  go("/work/b", { opening: 1 })
  wait(600)
  go("/work/a", { opening: 0 })
  wait(220)
  assert.deepEqual(sent, ["/work/b", "/work/a"], "the router is told, so that it drops the slow one")
  assert.equal(text(), "shown")
  assert.deepEqual(asked(), nothing)
})

test("changing back to the page already on its way does not ask for it twice", () => {
  go("/work/b", { opening: 1 })
  wait(220)
  go("/work/c", { opening: 2 })
  wait(100)
  go("/work/b", { opening: 1 })
  assert.deepEqual(asked(), { opening: 1, returning: false })
  wait(1000)
  assert.deepEqual(sent, ["/work/b"])
  load("/work/b")
  assert.equal(text(), "shown")
})

test("without the room, links work at once", () => {
  setStage({ live: false })
  go("/work/b")
  assert.deepEqual(sent, ["/work/b"])
  assert.equal(text(), "shown")
})

test("a link to a section of the page that is just arriving shows that page", () => {
  go("/", { returning: true })
  wait(220)
  go("/#about")
  load("/")
  assert.equal(text(), "hidden")
  wait(220)
  assert.deepEqual(sent, ["/", "/#about"])
  assert.equal(text(), "shown", "the address changes but the page does not, so nothing else will say so")
})
