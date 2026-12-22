import { face, printAll, type Order, type Printed } from "./press"

const port = self as unknown as {
  fonts: FontFaceSet
  onmessage: ((e: MessageEvent<Order>) => void) | null
  postMessage(message: Printed | "done" | "failed", transfer?: Transferable[]): void
}

port.onmessage = async ({ data }) => {
  try {
    await Promise.all(
      (["sans", "serif"] as const).map(async (name) => {
        const { src, weight, stretch } = data.faces![name]
        const font = new FontFace(`print-${name}`, src, { weight, stretch })
        port.fonts.add(font)
        await font.load()
        face[name] = `print-${name}`
      }),
    )
    await printAll(data, (p) => port.postMessage(p, [p.bitmap]))
    port.postMessage("done")
  } catch {
    port.postMessage("failed")
  }
}
