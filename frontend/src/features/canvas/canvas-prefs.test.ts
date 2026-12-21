import { act, renderHook } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import {
  DEFAULT_STROKE,
  setShowAxes,
  setStrokeWidth,
  useShowAxes,
  useStrokeWidth,
} from "./canvas-prefs"

describe("line width", () => {
  it("defaults, updates subscribers, persists, and ignores unknown widths", () => {
    const { result } = renderHook(() => useStrokeWidth())
    expect(result.current).toBe(DEFAULT_STROKE)

    act(() => setStrokeWidth(4))
    expect(result.current).toBe(4)
    expect(localStorage.getItem("rectlens.canvas.stroke")).toBe("4")

    act(() => setStrokeWidth(99))
    expect(result.current).toBe(4)
  })
})

describe("axes", () => {
  it("are off by default, toggle and persist", () => {
    const { result } = renderHook(() => useShowAxes())
    expect(result.current).toBe(false)

    act(() => setShowAxes(true))
    expect(result.current).toBe(true)
    expect(localStorage.getItem("rectlens.canvas.axes")).toBe("1")

    act(() => setShowAxes(false))
    expect(result.current).toBe(false)
  })
})
