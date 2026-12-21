import { describe, expect, it } from "vitest"

import {
  boxFromCorners,
  flipY,
  fromCanvasBox,
  geometryKey,
  loadScene,
  makeNode,
  mergeRectangles,
  nextLabel,
  nodesToRectangles,
  placeBeside,
  rectanglesToNodes,
  saveScene,
  snapStep,
} from "./scene"

describe("scene helpers", () => {
  it("converts nodes to API rectangles and back", () => {
    const rects = [{ id: "A", x: 10, y: 20, width: 30, height: 40 }]
    expect(nodesToRectangles(rectanglesToNodes(rects))).toEqual(rects)
  })

  it("flips y between the API (bottom-left, y up) and the canvas", () => {
    const [node] = rectanglesToNodes([
      { id: "A", x: 0, y: 0, width: 10, height: 10 },
    ])
    expect(node.position).toEqual({ x: 0, y: -10 })
    expect(fromCanvasBox({ x: 0, y: -30, width: 20, height: 10 })).toEqual({
      x: 0,
      y: 20,
      width: 20,
      height: 10,
    })
    expect(flipY(0)).toBe(0)
  })

  it("snaps on the 10-unit grid, finer when zoomed in, never below 1", () => {
    expect(snapStep(0.5)).toBe(10)
    expect(snapStep(1)).toBe(10)
    expect(snapStep(2)).toBe(5)
    expect(snapStep(5)).toBe(2)
    expect(snapStep(40)).toBe(1)
    expect(boxFromCorners({ x: 0.4, y: 2.6 }, { x: 3.2, y: 0 }, 1)).toEqual({
      x: 0,
      y: 0,
      width: 3,
      height: 3,
    })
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
    // Canvas space is y-down: the top-left corner of (5, 5, 20 × 20) is at y = -25.
    expect(merged[0].position).toEqual({ x: 5, y: -25 })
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
