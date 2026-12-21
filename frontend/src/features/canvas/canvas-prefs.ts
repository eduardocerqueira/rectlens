import { useViewport, useViewportStore } from "@xyflow/react"
import { useSyncExternalStore } from "react"

import { snapStep } from "@/lib/scene"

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

function subscribe(notify: () => void) {
  listeners.add(notify)
  return () => {
    listeners.delete(notify)
  }
}

export function setStrokeWidth(width: number): void {
  if (!(STROKE_WIDTHS as readonly number[]).includes(width)) return
  stroke = width
  localStorage.setItem(KEY, String(width))
  for (const notify of listeners) notify()
}

/** The chosen rectangle line width, kept in the browser between visits. */
export function useStrokeWidth(): number {
  return useSyncExternalStore(subscribe, () => stroke)
}

const AXES_KEY = "rectlens.canvas.axes"
let axes = localStorage.getItem(AXES_KEY) === "1"

export function setShowAxes(show: boolean): void {
  axes = show
  localStorage.setItem(AXES_KEY, show ? "1" : "0")
  for (const notify of listeners) notify()
}

/** Whether the canvas shows the X/Y rulers, kept in the browser between visits. */
export function useShowAxes(): boolean {
  return useSyncExternalStore(subscribe, () => axes)
}

/**
 * Converts screen pixels to canvas units at the current zoom. Labels, lines and markers
 * use it so they keep the same size on screen however far the view is zoomed out.
 */
export function useScreenPx(): (px: number) => number {
  const { zoom } = useViewport()
  return (px) => px / zoom
}

/** The snap step at the current zoom; re-renders only when the step changes. */
export function useSnapStep(): number {
  return useViewportStore((s) => snapStep(s.transform[2]))
}
