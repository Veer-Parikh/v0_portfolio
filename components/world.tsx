"use client"

import { usePathname } from "next/navigation"
import { useEffect, useLayoutEffect, useRef } from "react"
import { arrived, stay } from "@/lib/moves"
import { useGo } from "@/lib/navigate"
import { CRAMPED } from "@/lib/screen"
import { setStage } from "@/lib/stage"
import type { World as Room } from "@/lib/world"

declare global {
  interface Window {
    /** Set by the inline script in the layout: gives up on the 3D layout, and turns 0, if this never starts. */
    __fx?: ReturnType<typeof setTimeout> | 0
    /** Set by the same script when the only thing missing is height. */
    __short?: boolean
  }
}

const wanted = () => document.documentElement.classList.contains("fx")
// Asked for as soon as this file runs, ahead of React.
const loading = typeof document !== "undefined" && wanted() ? import("@/lib/world") : null
loading?.catch(() => {})

const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect

/** The room behind every page. It is mounted once and stays while pages change. */
export default function World() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const room = useRef<Room>(null)
  const path = usePathname()
  const go = useGo()
  const latest = useRef(go)
  latest.current = go

  useEffect(() => {
    let gone = false
    // Too late is as good as gone: someone is already reading the plain page.
    const unwanted = () => gone || window.__fx === 0
    const begin = () =>
      (loading ?? import("@/lib/world"))
        .then(async ({ createWorld }) => {
          if (gone) return
          const made = await createWorld(canvas.current!, (...to) => latest.current(...to), unwanted)
          clearTimeout(window.__fx || undefined)
          if (gone) return made.dispose()
          room.current = made
          made.route(location.pathname)
        })
        .catch((error) => {
          if (gone) return
          console.warn("Showing the plain page instead of the 3D one.", error)
          document.documentElement.classList.remove("fx", "flow")
          setStage({ live: false })
        })
    // Opened on a phone held sideways: start once it is turned upright.
    const turned = () => {
      if (matchMedia(CRAMPED).matches) return
      removeEventListener("resize", turned)
      document.documentElement.classList.add("fx")
      begin()
    }
    if (wanted()) begin()
    else if (window.__short) addEventListener("resize", turned)
    return () => {
      gone = true
      removeEventListener("resize", turned)
      room.current?.dispose()
      room.current = null
    }
  }, [])

  // The browser's own Back and Forward come before a move that has not gone through yet.
  useEffect(() => {
    addEventListener("popstate", stay)
    return () => removeEventListener("popstate", stay)
  }, [])

  useBeforePaint(() => {
    room.current?.route(path)
    arrived()
  }, [path])

  return <canvas ref={canvas} className="world" aria-hidden="true" />
}
