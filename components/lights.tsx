"use client"

import { usePathname } from "next/navigation"
import { useEffect, useLayoutEffect, useSyncExternalStore } from "react"
import { page } from "@/lib/rooms"
import { getStage } from "@/lib/stage"
import { followTheme, getTheme, setTheme, subscribe, tint, wear, type Theme } from "@/lib/theme"

const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect

/** The switch in the header. Its mark is a disc, whose hole grows and slides aside when the lights go off, which leaves a crescent. */
export default function Lights() {
  const theme = useSyncExternalStore<Theme>(subscribe, getTheme, () => "light")
  const path = usePathname()
  useEffect(followTheme, [])
  useBeforePaint(wear, [])
  // The page arrives with the browser's bars set for the computer's theme. The room does this while it runs.
  useBeforePaint(() => {
    if (!getStage().live) tint(page[theme].ground)
  }, [theme, path])

  return (
    <button
      type="button"
      className="lights"
      role="switch"
      aria-checked={theme === "dark"}
      aria-label="Dark mode"
      title="Dark mode"
      onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
    >
      <i />
    </button>
  )
}
