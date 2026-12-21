import { describe, expect, it } from "vitest"

import { axisSteps, niceStep, ticks } from "./axis"

describe("niceStep", () => {
  it.each([
    [0.3, 0.5],
    [1, 1],
    [1.2, 2],
    [3, 5],
    [7, 10],
    [10, 10],
    [11, 20],
    [240, 500],
  ])("%s → %s", (min, step) => expect(niceStep(min)).toBeCloseTo(step))

  it("falls back to 1 for a non-positive minimum", () => {
    expect(niceStep(0)).toBe(1)
  })
})

describe("axisSteps", () => {
  it("keeps minor ticks about 10 px apart and majors a multiple of minor", () => {
    for (const zoom of [0.1, 0.5, 1, 2, 7, 40]) {
      const { minor, major } = axisSteps(zoom)
      expect(minor * zoom).toBeGreaterThanOrEqual(10 - 1e-9)
      expect(minor * zoom).toBeLessThan(50)
      expect((major / minor) % 1).toBeCloseTo(0)
      expect(major).toBeGreaterThan(minor)
    }
  })

  it("uses canvas-unit steps at zoom 1", () => {
    expect(axisSteps(1)).toEqual({ minor: 10, major: 50 })
  })
})

describe("ticks", () => {
  it("lists the multiples of the step, aligned on 0", () => {
    expect(ticks(-12, 31, 10)).toEqual([-10, 0, 10, 20, 30])
    expect(ticks(5, 5, 5)).toEqual([5])
  })

  it("keeps fractional steps free of float noise", () => {
    expect(ticks(0, 1, 0.2)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1])
  })
})
