import { describe, expect, it } from "vitest"

import {
  boxFromCorners,
  geometryKey,
  makeNode,
  mergeRectangles,
  nextLabel,
  nodesToRectangles,
  rectanglesToNodes,
} from "./scene"

describe("scene helpers", () => {
  it("converts nodes to API rectangles and back", () => {
    const rects = [{ id: "A", x: 10, y: 20, width: 30, height: 40 }]
    expect(nodesToRectangles(rectanglesToNodes(rects))).toEqual(rects)
  })

  it("normalises and snaps a dragged box to the grid", () => {
    expect(boxFromCorners({ x: 52, y: 48 }, { x: 11, y: 9 })).toEqual({
      x: 10,
      y: 10,
      width: 40,
      height: 40,
    })
  })

  it("picks the next free label", () => {
    const nodes = [
      makeNode("R1", { x: 0, y: 0, width: 10, height: 10 }),
      makeNode("R3", { x: 0, y: 0, width: 10, height: 10 }),
    ]
    expect(nextLabel(nodes)).toBe("R2")
  })

  it("keys geometry only", () => {
    const a = [{ id: "R1", x: 0, y: 0, width: 1, height: 1 }]
    expect(geometryKey(a)).toBe("R1:0,0,1,1")
  })

  it("merges an edited scene, keeping nodes of labels that remain", () => {
    const [a, b] = rectanglesToNodes([
      { id: "R1", x: 0, y: 0, width: 10, height: 10 },
      { id: "R2", x: 20, y: 0, width: 10, height: 10 },
    ])
    const merged = mergeRectangles(
      [a, b],
      [
        { id: "R1", x: 5, y: 5, width: 20, height: 20 },
        { id: "R3", x: 50, y: 0, width: 10, height: 10 },
      ]
    )
    expect(merged.map((n) => n.data.label)).toEqual(["R1", "R3"])
    expect(merged[0].id).toBe(a.id)
    expect(merged[0].position).toEqual({ x: 5, y: 5 })
    expect(merged[0].width).toBe(20)
  })
})
