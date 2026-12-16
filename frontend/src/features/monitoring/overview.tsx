import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  XAxis,
  YAxis,
} from "recharts"

import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import type { Relation } from "@/lib/api"
import { RELATION_ORDER, RELATIONS } from "@/lib/relations"
import { CLIENTS, clientConfig, clientKey } from "./series"
import type { Summary, Window } from "./use-monitoring"

const nf = new Intl.NumberFormat()
const pct = (v: number) => `${Math.round(v * 100)}%`
const ms = (v: number | null | undefined) =>
  v == null
    ? "—"
    : v < 10
      ? `${v.toFixed(1)} ms`
      : `${nf.format(Math.round(v))} ms`

function Tile({
  label,
  value,
  detail,
}: {
  label: string
  value: string
  detail?: string
}) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 font-heading text-2xl font-semibold tabular-nums">
        {value}
      </p>
      {detail && <p className="mt-1 text-xs text-muted-foreground">{detail}</p>}
    </div>
  )
}

function Panel({
  title,
  subtitle,
  children,
  className,
}: {
  title: string
  subtitle: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <section className={`rounded-lg border bg-card p-4 ${className ?? ""}`}>
      <h3 className="font-heading text-sm font-semibold">{title}</h3>
      <p className="mb-3 text-xs text-muted-foreground">{subtitle}</p>
      {children}
    </section>
  )
}

const Empty = ({ text }: { text: string }) => (
  <p className="flex h-48 items-center justify-center text-xs text-muted-foreground">
    {text}
  </p>
)

function timeLabel(iso: string, window: Window) {
  const d = new Date(iso)
  return window === "7d" || window === "all"
    ? d.toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
      })
    : d.toLocaleTimeString(undefined, {
        hour: "2-digit",
        minute: "2-digit",
        // 5 minutes in 24 bars: about 12 s apart, so minutes alone repeat.
        ...(window === "5m" && { second: "2-digit" }),
      })
}

function Timeline({ summary, window }: { summary: Summary; window: Window }) {
  const data = summary.timeline.map((b) => {
    const row: Record<string, string | number> = {
      t: timeLabel(b.start, window),
    }
    for (const [client, n] of Object.entries(b.by_client)) {
      const key = clientKey(client)
      row[key] = ((row[key] as number | undefined) ?? 0) + n
    }
    return row
  })
  const present = [...CLIENTS, "other"].filter((k) => data.some((r) => r[k]))
  if (present.length === 0) return <Empty text="No API calls in this window." />
  return (
    <ChartContainer config={clientConfig} className="h-56 w-full">
      <BarChart data={data} margin={{ left: 0, right: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="t" tickLine={false} axisLine={false} minTickGap={24} />
        <YAxis
          allowDecimals={false}
          tickLine={false}
          axisLine={false}
          width={32}
        />
        <ChartTooltip
          cursor={false}
          content={<ChartTooltipContent indicator="line" />}
        />
        <ChartLegend content={<ChartLegendContent />} itemSorter={null} />
        {present.map((key, i) => (
          <Bar
            key={key}
            dataKey={key}
            stackId="calls"
            fill={`var(--color-${key})`}
            stroke="var(--card)"
            strokeWidth={2}
            maxBarSize={24}
            radius={i === present.length - 1 ? [4, 4, 0, 0] : 0}
          />
        ))}
      </BarChart>
    </ChartContainer>
  )
}

const relationConfig: ChartConfig = Object.fromEntries(
  RELATION_ORDER.map((r) => [
    r,
    { label: RELATIONS[r].label, color: RELATIONS[r].color },
  ])
)

function Relations({ summary }: { summary: Summary }) {
  const data = RELATION_ORDER.map((r: Relation) => ({
    relation: r,
    label: RELATIONS[r].label,
    count: summary.analyses.relations[r] ?? 0,
  }))
  if (!summary.analyses.pairs) return <Empty text="No pairs classified yet." />
  return (
    <ChartContainer config={relationConfig} className="h-56 w-full">
      <BarChart data={data} layout="vertical" margin={{ left: 0, right: 40 }}>
        <XAxis type="number" hide allowDecimals={false} />
        <YAxis
          type="category"
          dataKey="label"
          tickLine={false}
          axisLine={false}
          width={88}
        />
        <ChartTooltip
          cursor={false}
          content={<ChartTooltipContent hideIndicator nameKey="relation" />}
        />
        <Bar dataKey="count" maxBarSize={24} radius={[0, 4, 4, 0]}>
          {data.map((d) => (
            <Cell key={d.relation} fill={RELATIONS[d.relation].color} />
          ))}
          <LabelList
            dataKey="count"
            position="right"
            className="fill-foreground"
            fontSize={11}
          />
        </Bar>
      </BarChart>
    </ChartContainer>
  )
}

const protocolConfig: ChartConfig = {
  calls: { label: "Calls", theme: { light: "#257de0", dark: "#338ced" } },
}
const PROTOCOL_LABELS: Record<string, string> = {
  mcp: "MCP tools",
  a2a: "A2A messages",
  llm: "LLM calls",
}

function Agents({ summary }: { summary: Summary }) {
  const data = Object.keys(PROTOCOL_LABELS).map((p) => ({
    label: PROTOCOL_LABELS[p],
    calls: summary.agents.by_protocol[p] ?? 0,
  }))
  if (!summary.agents.total)
    return <Empty text="No MCP, A2A or LLM calls yet." />
  return (
    <ChartContainer config={protocolConfig} className="h-56 w-full">
      <BarChart data={data} layout="vertical" margin={{ left: 0, right: 40 }}>
        <XAxis type="number" hide allowDecimals={false} />
        <YAxis
          type="category"
          dataKey="label"
          tickLine={false}
          axisLine={false}
          width={96}
        />
        <ChartTooltip
          cursor={false}
          content={<ChartTooltipContent hideIndicator />}
        />
        <Bar
          dataKey="calls"
          fill="var(--color-calls)"
          maxBarSize={24}
          radius={[0, 4, 4, 0]}
        >
          <LabelList
            dataKey="calls"
            position="right"
            className="fill-foreground"
            fontSize={11}
          />
        </Bar>
      </BarChart>
    </ChartContainer>
  )
}

export function Overview({
  summary,
  window,
}: {
  summary: Summary
  window: Window
}) {
  const { requests, analyses, agents } = summary
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Tile
          label="API calls"
          value={nf.format(requests.total)}
          detail={`${nf.format(requests.errors)} errors${requests.total ? ` (${pct(requests.errors / requests.total)})` : ""}`}
        />
        <Tile
          label="Latency p95"
          value={ms(requests.p95_ms)}
          detail={`p50 ${ms(requests.p50_ms)}`}
        />
        <Tile
          label="Analyses"
          value={nf.format(analyses.total)}
          detail={`${nf.format(analyses.pairs)} pairs classified`}
        />
        <Tile
          label="Agent calls"
          value={nf.format(agents.total)}
          detail={`${nf.format(agents.failed)} failed`}
        />
        <Tile
          label="LLM tokens"
          value={nf.format(agents.input_tokens + agents.output_tokens)}
          detail={`${nf.format(agents.input_tokens)} in / ${nf.format(agents.output_tokens)} out`}
        />
        <Tile
          label="Vision agreement"
          value={
            agents.mean_agreement == null ? "—" : pct(agents.mean_agreement)
          }
          detail="mean LLM vs engine"
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel
          title="API calls over time"
          subtitle="Per client, stacked"
          className="lg:col-span-3"
        >
          <Timeline summary={summary} window={window} />
        </Panel>
        <Panel
          title="Relations found"
          subtitle="Pairs per relation (a pair can have several)"
        >
          <Relations summary={summary} />
        </Panel>
        <Panel title="Agent calls" subtitle="By protocol">
          <Agents summary={summary} />
        </Panel>
        <Panel title="Logs" subtitle="Records per level">
          <ul className="space-y-1 text-sm">
            {Object.entries(summary.logs).map(([level, n]) => (
              <li
                key={level}
                className="flex justify-between font-mono text-xs"
              >
                <span>{level}</span>
                <span className="tabular-nums">{nf.format(n)}</span>
              </li>
            ))}
            {Object.keys(summary.logs).length === 0 && (
              <Empty text="No log records." />
            )}
          </ul>
        </Panel>
      </div>
    </div>
  )
}
