import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { api } from "@/lib/api"
import { rectanglesToNodes } from "@/lib/scene"
import { ChatPanel } from "./chat-panel"
import { resetChat } from "./chat-store"
import { DEFAULT_LLM_SETTINGS, updateLLMSettings } from "./llm-settings"

const nodes = rectanglesToNodes([
  { id: "R1", x: 0, y: 0, width: 100, height: 100 },
])
const result = {
  message: "Added R2 inside R1.",
  actions: [
    { op: "add" as const, id: "R2", x: 10, y: 10, width: 20, height: 20 },
  ],
  rectangles: [
    { id: "R1", x: 0, y: 0, width: 100, height: 100 },
    { id: "R2", x: 10, y: 10, width: 20, height: 20 },
  ],
  usage: {
    vendor: "anthropic" as const,
    model: "m",
    requests: 1,
    input_tokens: 1,
    output_tokens: 1,
  },
}

describe("ChatPanel", () => {
  afterEach(() => {
    vi.restoreAllMocks()
    resetChat()
  })

  it("sends the scene with the key header and applies the actions", async () => {
    updateLLMSettings({
      ...DEFAULT_LLM_SETTINGS,
      mode: "advanced",
      apiKey: "sk-1",
    })
    const post = vi
      .spyOn(api, "POST")
      .mockResolvedValue({ data: result, response: new Response() } as never)
    const onApply = vi.fn()
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ChatPanel nodes={nodes} onApply={onApply} />
      </QueryClientProvider>
    )

    await userEvent.type(
      screen.getByLabelText("Message"),
      "add one inside{Enter}"
    )

    await waitFor(() => expect(onApply).toHaveBeenCalledWith(result.rectangles))
    expect(screen.getByText("Added R2 inside R1.")).toBeInTheDocument()
    expect(screen.getByText("add R2")).toBeInTheDocument()
    const [path, init] = post.mock.calls[0] as unknown as [
      string,
      {
        params: { header: Record<string, string> }
        body: { message: string; rectangles: unknown[] }
      },
    ]
    expect(path).toBe("/api/v1/advanced/chat")
    expect(init.params.header).toEqual({ "X-LLM-API-Key": "sk-1" })
    expect(init.body.message).toBe("add one inside")
    expect(init.body.rectangles).toHaveLength(1)
  })

  it("shows API errors", async () => {
    vi.spyOn(api, "POST").mockResolvedValue({
      error: { message: "an API key for anthropic is needed" },
      response: new Response(null, { status: 400 }),
    } as never)
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ChatPanel nodes={nodes} onApply={vi.fn()} />
      </QueryClientProvider>
    )
    await userEvent.click(screen.getByText(/Explain how R1 and R2 relate/))
    expect(
      await screen.findByText(/an API key for anthropic is needed/)
    ).toBeInTheDocument()
  })

  it("keeps the conversation and the draft across page switches", async () => {
    const post = vi.spyOn(api, "POST").mockResolvedValue({
      data: result,
      response: new Response(),
    } as never)
    const panel = () => (
      <QueryClientProvider client={new QueryClient()}>
        <ChatPanel nodes={nodes} onApply={vi.fn()} />
      </QueryClientProvider>
    )
    const first = render(panel())
    await userEvent.type(screen.getByLabelText("Message"), "add one{Enter}")
    expect(await screen.findByText("Added R2 inside R1.")).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText("Message"), "half typed")
    first.unmount()

    render(panel())
    expect(screen.getByText("add one")).toBeInTheDocument()
    expect(screen.getByText("Added R2 inside R1.")).toBeInTheDocument()
    expect(screen.getByLabelText("Message")).toHaveValue("half typed")

    // The next request carries the kept history.
    await userEvent.type(screen.getByLabelText("Message"), "{Enter}")
    await waitFor(() => expect(post).toHaveBeenCalledTimes(2))
    const [, init] = post.mock.calls[1] as unknown as [
      string,
      { body: { history: unknown[] } },
    ]
    expect(init.body.history).toEqual([
      { role: "user", content: "add one" },
      { role: "assistant", content: "Added R2 inside R1." },
    ])
  })

  it("starts a new chat and offers suggestions at any time", async () => {
    vi.spyOn(api, "POST").mockResolvedValue({
      data: result,
      response: new Response(),
    } as never)
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ChatPanel nodes={nodes} onApply={vi.fn()} />
      </QueryClientProvider>
    )
    await userEvent.click(screen.getByText(/Describe the whole scene/))
    expect(await screen.findByText("Added R2 inside R1.")).toBeInTheDocument()

    // A suggestion from the lightbulb goes into the box, to edit before sending.
    await userEvent.click(screen.getByLabelText("Suggestions"))
    await userEvent.click(
      await screen.findByRole("button", { name: /3×3 grid of squares/ })
    )
    expect(screen.getByLabelText("Message")).toHaveValue(
      "Draw a 3×3 grid of squares that touch their neighbours"
    )

    await userEvent.click(screen.getByRole("button", { name: /New chat/ }))
    expect(screen.queryByText("Added R2 inside R1.")).not.toBeInTheDocument()
    expect(screen.getByLabelText("Message")).toHaveValue("")
    expect(screen.getByText("Build")).toBeInTheDocument()
  })
})
