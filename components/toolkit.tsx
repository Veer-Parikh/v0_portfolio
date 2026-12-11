import { stack } from "@/lib/data"

/* Engineering toolkit, lifted out of About into its own section. Layout is provisional. */
export default function Toolkit() {
  return (
    <section className="toolkit inner" id="stack" aria-labelledby="toolkit-title">
      <div className="section-meta">
        <span className="meta">
          <i className="pip" />
          03 / TOOLKIT
        </span>
        <span className="meta">{stack.reduce((n, g) => n + g.items.length, 0)} TOOLS</span>
      </div>
      <h2 id="toolkit-title">
        Engineering toolkit<span>.</span>
      </h2>
      <dl className="toolkit-grid">
        {stack.map((g) => (
          <div key={g.group} className={g.focus ? "focus" : undefined}>
            <dt>{g.group}</dt>
            <dd>{g.items.join(" · ")}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
