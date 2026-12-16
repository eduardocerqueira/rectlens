import { keepPreviousData, useQuery } from "@tanstack/react-query"

import { api, unwrap, type Schemas } from "@/lib/api"

export type Window = "5m" | "15m" | "1h" | "24h" | "7d" | "all"
export type Summary = Schemas["Summary"]
export type Table = "requests" | "analyses" | "agents" | "logs"

export type Rows = {
  requests: Schemas["RequestRow"]
  analyses: Schemas["AnalysisRow"]
  agents: Schemas["AgentRow"]
  logs: Schemas["LogRow"]
}

export const PAGE_SIZE = 25

/** Auto-refresh interval when live mode is on. */
export const REFRESH_MS = 5000

export function useSummary(window: Window, live: boolean) {
  return useQuery({
    queryKey: ["monitoring", "summary", window],
    queryFn: async () =>
      unwrap(
        await api.GET("/api/v1/monitoring/summary", {
          params: { query: { window } },
        })
      ),
    refetchInterval: live ? REFRESH_MS : false,
    placeholderData: keepPreviousData,
  })
}

export function useRows<T extends Table>(
  table: T,
  window: Window,
  filters: Record<string, string>,
  page: number,
  live: boolean
) {
  return useQuery({
    queryKey: ["monitoring", table, window, filters, page],
    queryFn: async () => {
      const query = {
        window,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
        ...filters,
      }
      // The list routes share one shape, so one typed call serves all four.
      const result = await api.GET(
        `/api/v1/monitoring/${table}` as "/api/v1/monitoring/requests",
        {
          params: { query: query as never },
        }
      )
      return unwrap(result) as unknown as { items: Rows[T][]; total: number }
    },
    refetchInterval: live ? REFRESH_MS : false,
    placeholderData: keepPreviousData,
  })
}

export const exportUrl = (
  table: Table,
  window: Window,
  filters: Record<string, string> = {}
) =>
  `/api/v1/monitoring/export/${table}.csv?${new URLSearchParams({ window, ...filters })}`
