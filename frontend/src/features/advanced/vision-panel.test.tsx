import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { api } from "@/lib/api"
import { rectanglesToNodes } from "@/lib/scene"
import { DEFAULT_LLM_SETTINGS, updateLLMSettings } from "./llm-settings"
import { VisionPanel } from "./vision-panel"
import { sameRectangles, setVisionCheck } from "./vision-result"

vi.mock("./capture", () => ({
  captureCanvas: vi.fn(async () => "data:image/png;base64,AA=="),
  nextPaint: vi.fn(async () => {}),
}))

const rects = [
  { id: "R1", x: 0, y: 0, width: 100, height: 100 },
  { id: "R2", x: 10, y: 10, width: 20, height: 20 },
]
const result = {
  engine: { rectangles: [], pairs: [], summary: [], totals: {} },
  llm: { pairs: [], notes: null },
  agreement: {
    score: 1,
    matched: 1,
    total: 1,
    pairs: [
      {
        a: "R1",
        b: "R2",
        engine_relations: ["containment"],
        engine_adjacency_kind: null,
        llm_relations: ["containment"],
        llm_adjacency_kind: null,
        llm_reason: null,
        match: true,
      },
    ],
  },
  usage: {
    vendor: "anthropic",
    model: "m",
    requests: 1,
    input_tokens: 1,
    output_tokens: 1,
  },
}

function panel(nodes = rectanglesToNodes(rects)) {
  return (
    <QueryClientProvider client={new QueryClient()}>
      <VisionPanel nodes={nodes} onBeforeCapture={() => {}} />
    </QueryClientProvider>
  )
}

describe("VisionPanel", () => {
  afterEach(() => {
    vi.restoreAllMocks()
    setVisionCheck(null)
  })

  it("keeps the last result until the user clears it", async () => {
    updateLLMSettings({ ...DEFAULT_LLM_SETTINGS, mode: "advanced" })
    vi.spyOn(api, "GET").mockResolvedValue({
      data: [],
      response: new Response(),
    } as never)
    vi.spyOn(api, "POST").mockResolvedValue({
      data: result,
      response: new Response(),
    } as never)

    const first = render(panel())
    await userEvent.click(screen.getByRole("button", { name: /vision check/i }))
    expect(await screen.findByText("100%")).toBeInTheDocument()
    first.unmount()

    // Back from another page, with a rectangle moved: still there, marked as old.
    const moved = rectanglesToNodes([rects[0], { ...rects[1], x: 50 }])
    render(panel(moved))
    expect(screen.getByText("100%")).toBeInTheDocument()
    expect(screen.getByText(/canvas changed since this check/i)).toBeVisible()

    await userEvent.click(
      screen.getByRole("button", { name: "Clear vision result" })
    )
    expect(screen.queryByText("100%")).not.toBeInTheDocument()
  })

  it("compares rectangles in any order", () => {
    expect(sameRectangles(rects, [...rects].reverse())).toBe(true)
    expect(sameRectangles(rects, [rects[0]])).toBe(false)
    expect(sameRectangles(rects, [rects[0], { ...rects[1], width: 21 }])).toBe(
      false
    )
  })
})
