import { useViewport } from "@xyflow/react"
import { useSyncExternalStore } from "react"

/** Rectangle line widths offered in the toolbar, in screen pixels. */
export const STROKE_WIDTHS = [1, 2, 3, 4, 6] as const
export const DEFAULT_STROKE = 2

const KEY = "rectlens.canvas.stroke"
const listeners = new Set<() => void>()

function read(): number {
  const saved = Number(localStorage.getItem(KEY))
  return (STROKE_WIDTHS as readonly number[]).includes(saved)
    ? saved
    : DEFAULT_STROKE
}

let stroke = read()

export function setStrokeWidth(width: number): void {
  if (!(STROKE_WIDTHS as readonly number[]).includes(width)) return
  stroke = width
  localStorage.setItem(KEY, String(width))
  for (const notify of listeners) notify()
}

/** The chosen rectangle line width, kept in the browser between visits. */
export function useStrokeWidth(): number {
  return useSyncExternalStore(
    (notify) => {
      listeners.add(notify)
      return () => listeners.delete(notify)
    },
    () => stroke
  )
}

/**
 * Converts screen pixels to canvas units at the current zoom. Labels, lines and markers
 * use it so they keep the same size on screen however far the view is zoomed out.
 */
export function useScreenPx(): (px: number) => number {
  const { zoom } = useViewport()
  return (px) => px / zoom
}
