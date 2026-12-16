import type { Node } from "@xyflow/react"

import type { RectangleIn } from "@/lib/api"

export const GRID = 10
export const MIN_SIZE = GRID

export type RectNodeData = { label: string }
export type RectNode = Node<RectNodeData, "rect">

/** Canvas nodes → API rectangles (flow coordinates: top-left origin, y down). */
export function nodesToRectangles(nodes: RectNode[]): RectangleIn[] {
  return nodes.map((n) => ({
    id: n.data.label,
    x: Math.round(n.position.x),
    y: Math.round(n.position.y),
    width: Math.round(n.width ?? n.measured?.width ?? MIN_SIZE),
    height: Math.round(n.height ?? n.measured?.height ?? MIN_SIZE),
  }))
}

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
    position: { x: r.x, y: r.y },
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

export const snap = (v: number) => Math.round(v / GRID) * GRID

/** Normalised, grid-snapped box from two drag corners. */
export function boxFromCorners(
  a: { x: number; y: number },
  b: { x: number; y: number }
) {
  const x1 = snap(Math.min(a.x, b.x))
  const y1 = snap(Math.min(a.y, b.y))
  const x2 = snap(Math.max(a.x, b.x))
  const y2 = snap(Math.max(a.y, b.y))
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
          position: { x: r.x, y: r.y },
          width: r.width,
          height: r.height,
        }
      : makeNode(label, r)
  })
}
