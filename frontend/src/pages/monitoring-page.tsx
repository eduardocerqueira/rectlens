import { RiErrorWarningLine, RiPulseLine } from "@remixicon/react"
import { useState } from "react"

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Overview } from "@/features/monitoring/overview"
import { MonitoringTable } from "@/features/monitoring/tables"
import {
  useSummary,
  type Table,
  type Window,
} from "@/features/monitoring/use-monitoring"

const WINDOWS: [Window, string][] = [
  ["5m", "Last 5 minutes"],
  ["15m", "Last 15 minutes"],
  ["1h", "Last hour"],
  ["24h", "Last 24 hours"],
  ["7d", "Last 7 days"],
  ["all", "All data"],
]

const TABLES: [Table, string][] = [
  ["requests", "API calls"],
  ["analyses", "Analyses"],
  ["agents", "Agents"],
  ["logs", "Logs"],
]

/** API calls, analyses, MCP/A2A/LLM calls and logs recorded by the server. */
export function MonitoringPage() {
  const [window, setWindow] = useState<Window>("5m")
  const [live, setLive] = useState(true)
  const summary = useSummary(window, live)

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-7xl space-y-4 p-4 md:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <div className="mr-auto">
            <h1 className="flex items-center gap-2 font-heading text-lg font-semibold">
              <RiPulseLine className="size-5" /> Monitoring
            </h1>
            <p className="text-xs text-muted-foreground">
              Everything the API served: UI, CLI, MCP, A2A and LLM calls.
            </p>
          </div>
          <Select value={window} onValueChange={(v) => setWindow(v as Window)}>
            <SelectTrigger size="sm" aria-label="Time window" className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {WINDOWS.map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <label className="flex items-center gap-2 text-xs">
            <Switch
              checked={live}
              onCheckedChange={setLive}
              aria-label="Auto-refresh"
            />
            Live
          </label>
        </div>

        <Tabs defaultValue="overview">
          <TabsList>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            {TABLES.map(([value, label]) => (
              <TabsTrigger key={value} value={value}>
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value="overview" className="pt-2">
            {summary.error && (
              <p className="flex items-center gap-1 text-sm text-destructive">
                <RiErrorWarningLine className="size-4" />{" "}
                {summary.error.message}
              </p>
            )}
            {summary.data && (
              <Overview summary={summary.data} window={window} />
            )}
          </TabsContent>
          {TABLES.map(([value]) => (
            <TabsContent key={value} value={value} className="pt-2">
              <MonitoringTable table={value} window={window} live={live} />
            </TabsContent>
          ))}
        </Tabs>
      </div>
    </div>
  )
}
