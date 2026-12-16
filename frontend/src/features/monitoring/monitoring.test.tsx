import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ReactNode } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { api } from "@/lib/api"
import { Overview } from "./overview"
import { MonitoringTable } from "./tables"
import { PAGE_SIZE, type Rows, type Summary } from "./use-monitoring"

const wrap = (ui: ReactNode) =>
  render(
    <QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>
  )

const summary: Summary = {
  window_seconds: 3600,
  requests: {
    total: 40,
    errors: 2,
    p50_ms: 3.2,
    p95_ms: 18.4,
    by_client: { ui: 30, cli: 10 },
  },
  analyses: { total: 12, pairs: 30, relations: {} },
  agents: {
    total: 0,
    failed: 0,
    by_protocol: {},
    input_tokens: 1200,
    output_tokens: 300,
    mean_agreement: 0.8,
  },
  logs: {},
  timeline: [],
}

const row = (i: number): Rows["requests"] => ({
  id: i,
  ts: "2026-12-16T10:00:00Z",
  client: "cli",
  method: "POST",
  path: `/api/v1/analyze/${i}`,
  status: i === 1 ? 500 : 200,
  duration_ms: 1.5,
  request_id: null,
})

describe("Overview", () => {
  it("shows the KPI tiles and empty-chart notes", () => {
    wrap(<Overview summary={summary} window="1h" />)

    expect(screen.getByText("40")).toBeInTheDocument()
    expect(screen.getByText("2 errors (5%)")).toBeInTheDocument()
    expect(screen.getByText("1,500")).toBeInTheDocument()
    expect(screen.getByText("80%")).toBeInTheDocument()
    expect(
      screen.getByText("No MCP, A2A or LLM calls yet.")
    ).toBeInTheDocument()
    expect(screen.getByText("No log records.")).toBeInTheDocument()
  })
})

describe("MonitoringTable", () => {
  afterEach(() => vi.restoreAllMocks())

  it("pages through server rows, filters and links the CSV export", async () => {
    const get = vi.spyOn(api, "GET").mockImplementation(((
      _path: string,
      init: { params: { query: { offset: number } } }
    ) =>
      Promise.resolve({
        data: {
          items: [row(init.params.query.offset + 1)],
          total: PAGE_SIZE + 1,
        },
        response: new Response(),
      })) as never)

    wrap(<MonitoringTable table="requests" window="24h" live={false} />)

    expect(await screen.findByText("/api/v1/analyze/1")).toBeInTheDocument()
    expect(screen.getByText("500")).toHaveClass("text-destructive")
    expect(screen.getByText(/page 1 of 2/)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /Export CSV/ })).toHaveAttribute(
      "href",
      "/api/v1/monitoring/export/requests.csv?window=24h"
    )

    await userEvent.click(screen.getByLabelText("Next page"))
    expect(
      await screen.findByText(`/api/v1/analyze/${PAGE_SIZE + 1}`)
    ).toBeInTheDocument()
    expect(screen.getByLabelText("Next page")).toBeDisabled()

    await userEvent.click(screen.getByLabelText("Client"))
    await userEvent.click(within(screen.getByRole("listbox")).getByText("CLI"))
    await waitFor(() =>
      expect(get).toHaveBeenLastCalledWith("/api/v1/monitoring/requests", {
        params: {
          query: { window: "24h", limit: PAGE_SIZE, offset: 0, client: "cli" },
        },
      })
    )
    expect(screen.getByRole("link", { name: /Export CSV/ })).toHaveAttribute(
      "href",
      "/api/v1/monitoring/export/requests.csv?window=24h&client=cli"
    )
  })
})
