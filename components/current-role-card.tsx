"use client"

import { currentRole } from "@/lib/data"
import { Candles } from "./candles"

export default function CurrentRoleCard() {
  return (
    <article className="inner role-wrap" aria-labelledby="current-role-title">
      <div className="role-card" onPointerMove={e => {
        if (e.pointerType !== "mouse") return
        const b = e.currentTarget.getBoundingClientRect()
        e.currentTarget.style.setProperty("--turn", ((e.clientX - b.left) / b.width * 4 - 2) + "deg")
        e.currentTarget.style.setProperty("--shine", ((e.clientX - b.left) / b.width * 100) + "%")
      }} onPointerLeave={e => e.currentTarget.style.removeProperty("--turn")}>
        <div className="role-content">
          <div className="role-dateline"><span>Current role</span>{currentRole.period}</div>
          <h2 id="current-role-title">{currentRole.role}<em>Applied {currentRole.track}</em></h2>
          <p>{currentRole.companyFull}</p>
          <div className="role-foot">{currentRole.location} · Full-time</div>
        </div>
        <div className="role-stub" aria-hidden="true">
          <strong>MCX</strong><Candles count={24} /><i />
        </div>
      </div>
    </article>
  )
}
