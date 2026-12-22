"use client"

import { useRouter } from "next/navigation"
import { useCallback } from "react"
import { move } from "./moves"
import { getStage, type Stage } from "./stage"

/** Client navigation that lets the text leave first. The objects start moving at once. */
export function useGo() {
  const router = useRouter()
  return useCallback(
    // The room puts the reader back where they were when they return to the shelf.
    (href: string, patch: Partial<Stage> = {}) => move(href, patch, () => router.push(href, { scroll: !getStage().returning })),
    [router],
  )
}
