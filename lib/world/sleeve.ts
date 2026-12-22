/** Sleeve art: a line drawing on a 300 unit square, read straight from its SVG file. */
export type Sleeve = { d: string; color: string; width: number }

export const SLEEVE = 300

/** Workers cannot decode SVG images, but they can draw the path inside one. */
export function readSleeve(svg: string): Sleeve {
  const get = (name: string) => svg.match(new RegExp(`\\s${name}="([^"]+)"`))?.[1]
  const d = get("d")
  const color = get("stroke")
  const width = Number(get("stroke-width"))
  if (!d || !color || !(width > 0) || get("viewBox") !== `0 0 ${SLEEVE} ${SLEEVE}`) throw new Error("Not a sleeve drawing")
  return { d, color, width }
}
