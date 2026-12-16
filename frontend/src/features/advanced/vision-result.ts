import { useSyncExternalStore } from "react"

import type { RectangleIn, Schemas } from "@/lib/api"

/** The last vision check and the rectangles it looked at. */
export type VisionCheck = {
  result: Schemas["VisionResult"]
  rectangles: RectangleIn[]
}

// Kept in memory, like the scene: it survives tab and page switches and is
// gone after a reload. Only a new check or Clear replaces it.
let last: VisionCheck | null = null
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function setVisionCheck(check: VisionCheck | null): void {
  last = check
  listeners.forEach((l) => l())
}

export function useVisionCheck(): VisionCheck | null {
  return useSyncExternalStore(subscribe, () => last)
}

/** Same rectangles (ids, positions and sizes), in any order. */
export function sameRectangles(a: RectangleIn[], b: RectangleIn[]): boolean {
  if (a.length !== b.length) return false
  const key = (r: RectangleIn) => `${r.id}:${r.x}:${r.y}:${r.width}:${r.height}`
  const seen = new Set(a.map(key))
  return b.every((r) => seen.has(key(r)))
}
