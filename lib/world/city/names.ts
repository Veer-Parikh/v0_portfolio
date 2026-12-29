/** Something on the screen, in CSS pixels. */
export type Area = { left: number; top: number; right: number; bottom: number }
/** A name with its feet at `x, y`, how large it is, and how near the front its place stands. */
export type Tag = { x: number; y: number; w: number; h: number; front: number }

const apart = (a: Area, b: Area, gap: number) => a.right + gap < b.left || b.right + gap < a.left || a.bottom + gap < b.top || b.bottom + gap < a.top
export const areaOf = ({ x, y, w, h }: Tag): Area => ({ left: x - w / 2, top: y - h, right: x + w / 2, bottom: y })

/** Which names there is room for. The ones in front come first, and nothing may cover the words that are there already. */
export function settle(tags: readonly Tag[], words: readonly Area[], first: number | null = null) {
  const shown: Area[] = []
  const room = tags.map(() => false)
  const order = tags.map((_, i) => i).sort((a, b) => (b === first ? 1 : 0) - (a === first ? 1 : 0) || tags[b].front - tags[a].front)
  for (const i of order) {
    const area = areaOf(tags[i])
    if (words.some((w) => !apart(area, w, 10)) || shown.some((s) => !apart(area, s, 3))) continue
    shown.push(area)
    room[i] = true
  }
  return room
}
