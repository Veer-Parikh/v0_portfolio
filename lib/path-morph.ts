const NUM = /-?\d*\.?\d+(?:e[-+]?\d+)?/gi

/** Interpolates two SVG paths that share a command structure (e.g. instances of a variable font). */
export function morphPath(a: string, b: string, t: number) {
  if (t <= 0) return a
  if (t >= 1) return b
  const from = a.match(NUM),
    to = b.match(NUM)
  if (!from || !to || from.length !== to.length) return t < 0.5 ? a : b
  let i = 0
  return a.replace(NUM, () => {
    const v = +from[i] + (+to[i] - +from[i]) * t
    i++
    return (Math.round(v * 10) / 10).toString()
  })
}

/** Picks a position along a list of path keyframes, t in [0, 1]. */
export function morphAlong(frames: readonly string[], t: number) {
  const span = Math.min(Math.max(t, 0), 1) * (frames.length - 1)
  const i = Math.min(frames.length - 2, Math.floor(span))
  return morphPath(frames[i], frames[i + 1], span - i)
}

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
export const range = (t: number, from: number, to: number) => clamp01((t - from) / (to - from))
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
export const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)
