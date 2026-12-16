import { describe, expect, it } from "vitest"

import {
  boxFromCorners,
  geometryKey,
  loadScene,
  makeNode,
  mergeRectangles,
  nextLabel,
  nodesToRectangles,
  placeBeside,
  rectanglesToNodes,
  saveScene,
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

describe("saved scene", () => {
  it("keeps the rectangles for the life of the page", () => {
    const rects = [
      { id: "R1", x: 0, y: 0, width: 100, height: 80 },
      { id: "R2", x: 10, y: 10, width: 20, height: 20 },
    ]
    saveScene(rects)
    expect(nodesToRectangles(loadScene())).toEqual(rects)
    saveScene([])
    expect(loadScene()).toEqual([])
  })
})

describe("placeBeside", () => {
  const existing = [{ id: "R1", x: 0, y: 20, width: 100, height: 80 }]
  const generated = [
    { id: "R1", x: 0, y: 0, width: 50, height: 50 },
    { id: "R2", x: 40, y: 10, width: 30, height: 30 },
  ]

  it("moves the batch to the right of the scene, keeping its layout", () => {
    expect(placeBeside(existing, generated)).toEqual([
      { id: "R1", x: 140, y: 20, width: 50, height: 50 },
      { id: "R2", x: 180, y: 30, width: 30, height: 30 },
    ])
  })

  it("leaves the batch alone on an empty canvas", () => {
    expect(placeBeside([], generated)).toBe(generated)
  })
})
