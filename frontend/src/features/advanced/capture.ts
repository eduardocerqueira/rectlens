import { getNodesBounds, getViewportForBounds } from "@xyflow/react"
import { toPng } from "html-to-image"

import type { RectNode } from "@/lib/scene"

const WIDTH = 1024
const HEIGHT = 768

/**
 * Elements left out of the picture: the engine's markers would give the answer away,
 * and the rulers are not part of the scene. They are SVG as well as HTML elements.
 */
const OVERLAY = "rl-overlay"

/**
 * PNG data URL of every rectangle (not just the visible part of the canvas),
 * fitted into a fixed-size image, without the analysis overlay.
 */
export async function captureCanvas(nodes: RectNode[]): Promise<string> {
  const viewport = document.querySelector<HTMLElement>(".react-flow__viewport")
  const flow = document.querySelector<HTMLElement>(".react-flow")
  if (!viewport || !flow) throw new Error("canvas not found")
  const { x, y, zoom } = getViewportForBounds(
    getNodesBounds(nodes),
    WIDTH,
    HEIGHT,
    0.1,
    4,
    "6%"
  )
  return toPng(viewport, {
    width: WIDTH,
    height: HEIGHT,
    backgroundColor: opaqueBackground(flow),
    style: {
      width: `${WIDTH}px`,
      height: `${HEIGHT}px`,
      transform: `translate(${x}px, ${y}px) scale(${zoom})`,
    },
    filter: (el) => !(el instanceof Element && el.classList.contains(OVERLAY)),
  })
}

/** First non-transparent background up the tree (a transparent PNG reads as black). */
function opaqueBackground(el: HTMLElement | null): string {
  for (; el; el = el.parentElement) {
    const color = getComputedStyle(el).backgroundColor
    if (color && color !== "transparent" && !/rgba\(.*,\s*0\)$/.test(color))
      return color
  }
  return "#ffffff"
}

/** Wait for React to paint (e.g. after clearing the selection highlight). */
export const nextPaint = () =>
  new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  )
