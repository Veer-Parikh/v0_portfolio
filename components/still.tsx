/** A picture of a project's disc or case for the plain layout, taken with the lights on and with them off. */
export default function Still({ name, width, height, className = "" }: { name: string; width: number; height: number; className?: string }) {
  const shared = { alt: "", width, height, loading: "lazy", decoding: "async" } as const
  return (
    <>
      <img src={`/stills/${name}.webp`} className={`${className} lit`} {...shared} />
      <img src={`/stills/dark/${name}.webp`} className={`${className} unlit`} {...shared} />
    </>
  )
}
