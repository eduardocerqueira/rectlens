import type { PairAnalysis, SceneAnalysis } from "@/lib/api"

const rect = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number
) => ({
  id,
  x,
  y,
  width,
  height,
})

const none = {
  intersection: { intersects: false, points: [] },
  containment: { contains: false, container: null },
  adjacency: { adjacent: false, kind: null, shared: [] },
  boundary_points: [],
}

const R1 = rect("R1", 0, 0, 20, 20)
const R2 = rect("R2", 0, 5, 5, 5)
const R3 = rect("R3", 18, 8, 6, 4)

export const containedTouching: PairAnalysis = {
  ...none,
  a: R1,
  b: R2,
  relations: ["containment", "adjacency"],
  containment: { contains: true, container: "a" },
  adjacency: {
    adjacent: true,
    kind: "sub-line",
    shared: [
      {
        side_a: "left",
        side_b: "left",
        kind: "sub-line",
        segment: { start: { x: 0, y: 5 }, end: { x: 0, y: 10 } },
      },
    ],
  },
}

export const crossing: PairAnalysis = {
  ...none,
  a: R1,
  b: R3,
  relations: ["intersection"],
  intersection: {
    intersects: true,
    points: [
      { x: 20, y: 8 },
      { x: 20, y: 12 },
    ],
  },
}

export const apart: PairAnalysis = {
  ...none,
  a: R2,
  b: R3,
  relations: ["separate"],
}

export const scene: SceneAnalysis = {
  rectangles: [R1, R2, R3],
  pairs: [containedTouching, crossing, apart],
  summaries: [
    {
      id: "R1",
      contains: ["R2"],
      contained_by: [],
      intersects: ["R3"],
      adjacent_to: ["R2"],
      identical_to: [],
    },
    {
      id: "R2",
      contains: [],
      contained_by: ["R1"],
      intersects: [],
      adjacent_to: ["R1"],
      identical_to: [],
    },
    {
      id: "R3",
      contains: [],
      contained_by: [],
      intersects: ["R1"],
      adjacent_to: [],
      identical_to: [],
    },
  ],
  totals: {
    intersection: 1,
    containment: 1,
    adjacency: 1,
    identical: 0,
    separate: 1,
  },
}
