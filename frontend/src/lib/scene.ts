import type { Node } from "@xyflow/react"

import type { RectangleIn } from "@/lib/api"
import { niceStep } from "@/lib/axis"

export const GRID = 10
/** Smallest rectangle side; the drawing and resize minimum follows snapStep instead. */
export const MIN_SIZE = 1

export type RectNodeData = { label: string }
export type RectNode = Node<RectNodeData, "rect">

/**
 * The API uses mathematical coordinates: (x, y) is a rectangle's bottom-left corner
 * and y grows upwards. React Flow lays nodes out in screen space (top-left corner,
 * y down), so y flips at this boundary: a canvas y is the negated API y.
 */
export const flipY = (y: number) => -y + 0 // + 0 turns -0 into 0

/** A box in canvas (screen) space → an API rectangle. */
export function fromCanvasBox(box: {
  x: number
  y: number
  width: number
  height: number
}): Pick<RectangleIn, "x" | "y" | "width" | "height"> {
  return { ...box, y: flipY(box.y + box.height) }
}

/** Canvas nodes → API rectangles. */
export function nodesToRectangles(nodes: RectNode[]): RectangleIn[] {
  return nodes.map((n) => {
    const height = Math.round(n.height ?? n.measured?.height ?? MIN_SIZE)
    return {
      id: n.data.label,
      x: Math.round(n.position.x),
      y: flipY(Math.round(n.position.y) + height),
      width: Math.round(n.width ?? n.measured?.width ?? MIN_SIZE),
      height,
    }
  })
}

/** Where an API rectangle's top-left corner sits on the canvas. */
const canvasPosition = (r: Pick<RectangleIn, "x" | "y" | "height">) => ({
  x: r.x,
  y: flipY(r.y + r.height),
})

/** API rectangles → canvas nodes. */
export function rectanglesToNodes(rects: RectangleIn[]): RectNode[] {
  return rects.map((r, i) => makeNode(r.id ?? `R${i + 1}`, r))
}

export function makeNode(
  label: string,
  r: Pick<RectangleIn, "x" | "y" | "width" | "height">
): RectNode {
  return {
    id: crypto.randomUUID(),
    type: "rect",
    position: canvasPosition(r),
    width: r.width,
    height: r.height,
    data: { label },
  }
}

/** Next free label R1, R2… */
export function nextLabel(nodes: RectNode[]): string {
  const used = new Set(nodes.map((n) => n.data.label))
  let i = 1
  while (used.has(`R${i}`)) i++
  return `R${i}`
}

export const snap = (v: number, step: number = GRID) =>
  Math.round(v / step) * step + 0

/**
 * Snap step (and smallest rectangle) at a zoom level: the 10-unit grid at normal zoom,
 * finer when zoomed in so a step stays about 10 px on screen, down to 1 unit. A fixed
 * grid would be 400 px wide at 40×, too coarse to draw or resize anything.
 */
export function snapStep(zoom: number): number {
  return Math.min(GRID, Math.max(1, niceStep(GRID / zoom)))
}

/** Normalised, grid-snapped box from two drag corners, in canvas (screen) space. */
export function boxFromCorners(
  a: { x: number; y: number },
  b: { x: number; y: number },
  step: number = GRID
) {
  const x1 = snap(Math.min(a.x, b.x), step)
  const y1 = snap(Math.min(a.y, b.y), step)
  const x2 = snap(Math.max(a.x, b.x), step)
  const y2 = snap(Math.max(a.y, b.y), step)
  return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 }
}

/** Stable key of the geometry only: changes when shapes move/resize/appear. */
export function geometryKey(rects: RectangleIn[]): string {
  return rects
    .map((r) => `${r.id}:${r.x},${r.y},${r.width},${r.height}`)
    .join("|")
}

/** Replace the scene with `rects`, keeping the nodes (ids, selection) of labels that remain. */
export function mergeRectangles(
  nodes: RectNode[],
  rects: RectangleIn[]
): RectNode[] {
  const byLabel = new Map(nodes.map((n) => [n.data.label, n]))
  return rects.map((r, i) => {
    const label = r.id ?? `R${i + 1}`
    const node = byLabel.get(label)
    return node
      ? {
          ...node,
          position: canvasPosition(r),
          width: r.width,
          height: r.height,
        }
      : makeNode(label, r)
  })
}

/**
 * The canvas scene, kept for the life of the page: it survives switching to another
 * page and back, and a reload starts empty.
 */
let savedScene: RectangleIn[] = []

export function loadScene(): RectNode[] {
  return rectanglesToNodes(savedScene)
}

export function saveScene(rects: RectangleIn[]): void {
  savedScene = rects
}

/**
 * Moves generated rectangles (keeping their layout) to the right of the existing ones,
 * so adding them leaves the current scene as it is.
 */
export function placeBeside(
  existing: RectangleIn[],
  rects: RectangleIn[]
): RectangleIn[] {
  if (existing.length === 0 || rects.length === 0) return rects
  const right = Math.max(...existing.map((r) => r.x + r.width))
  const base = Math.min(...existing.map((r) => r.y))
  const dx = snap(right + 4 * GRID) - Math.min(...rects.map((r) => r.x))
  const dy = snap(base) - Math.min(...rects.map((r) => r.y))
  return rects.map((r) => ({ ...r, x: r.x + dx, y: r.y + dy }))
}
