import { RiDownloadLine } from "@remixicon/react"
import { createColumnHelper, type RowData } from "@tanstack/react-table"
import { useState } from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { DataTable, features, type Columns } from "./data-table"
import { CLIENT_LABELS, CLIENTS } from "./series"
import {
  exportUrl,
  useRows,
  type Rows,
  type Table,
  type Window,
} from "./use-monitoring"

const time = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  })
const msCell = (v: number | null) => (v == null ? "—" : v.toFixed(1))
const ALL = "__all__"

function statusClass(status: number) {
  return status >= 500
    ? "text-destructive"
    : status >= 400
      ? "text-amber-600 dark:text-amber-400"
      : ""
}

const req = createColumnHelper<typeof features, Rows["requests"]>()
const ana = createColumnHelper<typeof features, Rows["analyses"]>()
const agt = createColumnHelper<typeof features, Rows["agents"]>()
const lg = createColumnHelper<typeof features, Rows["logs"]>()

const COLUMNS = {
  requests: req.columns([
    req.accessor("ts", { header: "Time", cell: (c) => time(c.getValue()) }),
    req.accessor("client", { header: "Client" }),
    req.accessor("method", { header: "Method" }),
    req.accessor("path", { header: "Path" }),
    req.accessor("status", {
      header: "Status",
      cell: (c) => (
        <span className={statusClass(c.getValue())}>{c.getValue()}</span>
      ),
    }),
    req.accessor("duration_ms", {
      header: "ms",
      cell: (c) => msCell(c.getValue()),
    }),
  ]),
  analyses: ana.columns([
    ana.accessor("ts", { header: "Time", cell: (c) => time(c.getValue()) }),
    ana.accessor("client", { header: "Client" }),
    ana.accessor("kind", { header: "Kind" }),
    ana.accessor("rectangles", { header: "Rects" }),
    ana.accessor("pairs", { header: "Pairs" }),
    ana.accessor("intersection", {
      header: "Int.",
      cell: (c) => c.getValue() ?? 0,
    }),
    ana.accessor("containment", {
      header: "Cont.",
      cell: (c) => c.getValue() ?? 0,
    }),
    ana.accessor("adjacency", {
      header: "Adj.",
      cell: (c) => c.getValue() ?? 0,
    }),
    ana.accessor("duration_ms", {
      header: "ms",
      cell: (c) => msCell(c.getValue()),
    }),
  ]),
  agents: agt.columns([
    agt.accessor("ts", { header: "Time", cell: (c) => time(c.getValue()) }),
    agt.accessor("protocol", { header: "Protocol" }),
    agt.accessor("operation", { header: "Operation" }),
    agt.accessor("client", {
      header: "Caller",
      cell: (c) => c.getValue() ?? "—",
    }),
    agt.accessor("model", {
      header: "Model",
      cell: (c) => c.getValue() ?? "—",
    }),
    agt.accessor(
      (r) =>
        r.input_tokens == null
          ? null
          : `${r.input_tokens} / ${r.output_tokens}`,
      {
        id: "tokens",
        header: "Tokens in/out",
        cell: (c) => c.getValue() ?? "—",
      }
    ),
    agt.accessor("agreement", {
      header: "Agreement",
      cell: (c) =>
        c.getValue() == null ? "—" : `${Math.round(c.getValue()! * 100)}%`,
    }),
    agt.accessor("ok", {
      header: "Result",
      cell: (c) =>
        c.getValue() ? (
          <Badge variant="outline">ok</Badge>
        ) : (
          <Badge variant="destructive" title={c.row.original.error ?? ""}>
            {c.row.original.error?.slice(0, 32) ?? "failed"}
          </Badge>
        ),
    }),
    agt.accessor("duration_ms", {
      header: "ms",
      cell: (c) => msCell(c.getValue()),
    }),
  ]),
  logs: lg.columns([
    lg.accessor("ts", { header: "Time", cell: (c) => time(c.getValue()) }),
    lg.accessor("level", {
      header: "Level",
      cell: (c) => (
        <span
          className={cn(
            ["ERROR", "CRITICAL"].includes(c.getValue()) && "text-destructive"
          )}
        >
          {c.getValue()}
        </span>
      ),
    }),
    lg.accessor("logger", { header: "Logger" }),
    lg.accessor("message", {
      header: "Message",
      cell: (c) => <span className="whitespace-pre-wrap">{c.getValue()}</span>,
    }),
  ]),
} satisfies { [K in Table]: Columns<Rows[K]> }

const FILTER: Record<
  Table,
  { name: string; label: string; options: [string, string][] }
> = {
  requests: {
    name: "client",
    label: "Client",
    options: CLIENTS.map((c) => [c, CLIENT_LABELS[c]]),
  },
  analyses: {
    name: "client",
    label: "Client",
    options: [...CLIENTS, "internal"].map((c) => [c, CLIENT_LABELS[c] ?? c]),
  },
  agents: {
    name: "protocol",
    label: "Protocol",
    options: [
      ["mcp", "MCP"],
      ["a2a", "A2A"],
      ["llm", "LLM"],
    ],
  },
  logs: {
    name: "level",
    label: "Level",
    options: ["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"].map((l) => [
      l,
      l,
    ]),
  },
}

export function MonitoringTable({
  table,
  window,
  live,
}: {
  table: Table
  window: Window
  live: boolean
}) {
  const [filter, setFilter] = useState(ALL)
  const [page, setPage] = useState(0)
  const spec = FILTER[table]
  const filters = filter === ALL ? {} : { [spec.name]: filter }
  const rows = useRows(table, window, filters, page, live)

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Select
          value={filter}
          onValueChange={(v) => {
            setFilter(v)
            setPage(0)
          }}
        >
          <SelectTrigger size="sm" aria-label={spec.label} className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All {spec.label.toLowerCase()}s</SelectItem>
            {spec.options.map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button size="sm" variant="outline" className="ml-auto" asChild>
          <a href={exportUrl(table, window, filters)} download>
            <RiDownloadLine /> Export CSV
          </a>
        </Button>
      </div>
      {rows.error && (
        <p className="text-xs text-destructive">{rows.error.message}</p>
      )}
      <DataTable
        columns={COLUMNS[table] as Columns<RowData>}
        rows={rows.data?.items}
        total={rows.data?.total ?? 0}
        page={page}
        onPage={setPage}
        loading={rows.isLoading}
      />
    </div>
  )
}
