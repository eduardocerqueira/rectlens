import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { scene } from "@/test/fixtures"
import { ResultsPanel } from "./results-panel"
import { SceneViewContext, visiblePairs, type SceneView } from "./scene-context"

const base: SceneView = {
  analysis: scene,
  selected: null,
  hovered: null,
  filter: null,
}

function renderPanel(view: Partial<SceneView> = {}) {
  const handlers = { onFilter: vi.fn(), onHover: vi.fn(), onSelect: vi.fn() }
  render(
    <SceneViewContext.Provider value={{ ...base, ...view }}>
      <ResultsPanel error={null} {...handlers} />
    </SceneViewContext.Provider>
  )
  return handlers
}

describe("ResultsPanel", () => {
  it("lists every pair with all its relation badges", () => {
    renderPanel()
    expect(screen.getByText("3 rectangles · 3 pairs")).toBeInTheDocument()
    expect(screen.getByText("R1 ↔ R2")).toBeInTheDocument()
    expect(screen.getByText("Adjacency (sub-line)")).toBeInTheDocument()
    expect(screen.getByText("crosses at (20, 8) (20, 12)")).toBeInTheDocument()
    expect(screen.getByText("R1 contains R2")).toBeInTheDocument()
  })

  it("filters by relation", async () => {
    const { onFilter } = renderPanel()
    await userEvent.click(
      screen.getByRole("button", { name: /Intersection 1/ })
    )
    expect(onFilter).toHaveBeenCalledWith("intersection")
  })

  it("shows only the selected rectangle's pairs", () => {
    renderPanel({ selected: "R3" })
    expect(screen.queryByText("R1 ↔ R2")).not.toBeInTheDocument()
    expect(screen.getByText("R1 ↔ R3")).toBeInTheDocument()
  })

  it("shows an empty state without analysis", () => {
    renderPanel({ analysis: undefined })
    expect(screen.getByText(/Draw rectangles/)).toBeInTheDocument()
  })
})

describe("visiblePairs", () => {
  it("prefers the hovered pair, then filter and selection", () => {
    expect(visiblePairs({ ...base, hovered: scene.pairs[1] })).toEqual([
      scene.pairs[1],
    ])
    expect(visiblePairs({ ...base, filter: "separate" })).toEqual([
      scene.pairs[2],
    ])
  })
})
