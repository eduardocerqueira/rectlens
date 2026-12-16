import type { ChartConfig } from "@/components/ui/chart"

/**
 * Clients in a fixed order: each keeps its colour whatever the window shows.
 * Categorical slots 1–6 of the validated reference palette, stepped per theme
 * (light passes with relief: legend, tooltip and the table tabs).
 */
export const CLIENTS = ["ui", "cli", "mcp", "a2a", "llm", "http"] as const

const SLOTS = [
  { light: "#257de0", dark: "#338ced" },
  { light: "#f47230", dark: "#e76624" },
  { light: "#00b894", dark: "#00a888" },
  { light: "#f2a600", dark: "#d28e05" },
  { light: "#ee7fac", dark: "#e24d8b" },
  { light: "#008a17", dark: "#0aac23" },
]
const OTHER = { light: "#8a8a8a", dark: "#6e6e6e" }

export const CLIENT_LABELS: Record<string, string> = {
  ui: "Web UI",
  cli: "CLI",
  mcp: "MCP",
  a2a: "A2A",
  llm: "LLM",
  http: "Other clients",
  other: "Other",
}

export const clientConfig: ChartConfig = Object.fromEntries([
  ...CLIENTS.map((c, i) => [c, { label: CLIENT_LABELS[c], theme: SLOTS[i] }]),
  ["other", { label: CLIENT_LABELS.other, theme: OTHER }],
])

/** Known clients keep their slot; anything else folds into "other". */
export const clientKey = (client: string) =>
  (CLIENTS as readonly string[]).includes(client) ? client : "other"
