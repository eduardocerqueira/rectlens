import { RiErrorWarningLine, RiShapesLine } from "@remixicon/react"

import { Badge } from "@/components/ui/badge"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { PairAnalysis, Relation } from "@/lib/api"
import { RELATION_ORDER, RELATIONS, relationLabel } from "@/lib/relations"
import { cn } from "@/lib/utils"
import { useSceneView, visiblePairs } from "./scene-context"

type Props = {
  error: Error | null
  onFilter: (relation: Relation | null) => void
  onHover: (pair: PairAnalysis | null) => void
  onSelect: (label: string | null) => void
}

export function RelationBadge({
  pair,
  relation,
}: {
  pair: PairAnalysis
  relation: Relation
}) {
  return (
    <Badge className={RELATIONS[relation].badge}>
      {relationLabel(pair, relation)}
    </Badge>
  )
}

const fmt = (p: { x: number; y: number }) => `(${p.x}, ${p.y})`

function pairDetails(pair: PairAnalysis): string[] {
  const details: string[] = []
  if (pair.intersection.intersects)
    details.push(`crosses at ${pair.intersection.points.map(fmt).join(" ")}`)
  if (pair.containment.contains) {
    const outer = pair.containment.container === "a" ? pair.a : pair.b
    const inner = outer === pair.a ? pair.b : pair.a
    details.push(`${outer.id} contains ${inner.id}`)
  }
  for (const s of pair.adjacency.shared)
    details.push(
      `${s.side_a}/${s.side_b} share ${fmt(s.segment.start)}–${fmt(s.segment.end)}`
    )
  return details
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center gap-2 p-8 text-center text-sm text-muted-foreground">
      <RiShapesLine className="size-8" />
      <p>
        Draw rectangles with the <kbd className="font-mono">R</kbd> tool or use{" "}
        <b>Generate</b>. Every pair is classified automatically.
      </p>
    </div>
  )
}

/** Side panel wrapper; advanced mode puts the analysis in a tab next to Vision and Chat. */
export function SidePanel({ children }: { children: React.ReactNode }) {
  return (
    <aside className="flex h-full w-full flex-col border-l bg-background md:w-96">
      {children}
    </aside>
  )
}

export function ResultsPanel(props: Props) {
  return (
    <SidePanel>
      <AnalysisContent {...props} />
    </SidePanel>
  )
}

export function AnalysisContent({ error, onFilter, onHover, onSelect }: Props) {
  const view = useSceneView()
  const { analysis } = view
  const pairs = visiblePairs({ ...view, hovered: null })

  return (
    <>
      <div className="border-b p-3">
        <h2 className="font-heading text-sm font-semibold">Analysis</h2>
        <p className="text-xs text-muted-foreground">
          {analysis
            ? `${analysis.rectangles.length} rectangles · ${analysis.pairs.length} pairs`
            : "No rectangles yet"}
          {view.selected && ` · showing ${view.selected}`}
        </p>
        {analysis && (
          <div
            className="mt-2 flex flex-wrap gap-1"
            role="group"
            aria-label="Filter by relation"
          >
            {RELATION_ORDER.map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={view.filter === r}
                onClick={() => onFilter(view.filter === r ? null : r)}
                className={cn(
                  "transition-opacity",
                  view.filter && view.filter !== r && "opacity-40"
                )}
              >
                <Badge className={RELATIONS[r].badge}>
                  {RELATIONS[r].label} {analysis.totals[r] ?? 0}
                </Badge>
              </button>
            ))}
          </div>
        )}
        {error && (
          <p className="mt-2 flex items-center gap-1 text-xs text-destructive">
            <RiErrorWarningLine className="size-3.5" /> {error.message}
          </p>
        )}
      </div>

      {!analysis ? (
        <EmptyState />
      ) : (
        <Tabs defaultValue="pairs" className="min-h-0 flex-1 gap-0">
          <TabsList className="mx-3 mt-2">
            <TabsTrigger value="pairs">Pairs</TabsTrigger>
            <TabsTrigger value="rectangles">Rectangles</TabsTrigger>
          </TabsList>
          <TabsContent value="pairs" className="min-h-0">
            <ScrollArea className="h-full">
              <ul className="divide-y" onMouseLeave={() => onHover(null)}>
                {pairs.map((pair) => (
                  <li
                    key={`${pair.a.id}-${pair.b.id}`}
                    className="cursor-default px-3 py-2 hover:bg-muted/60"
                    onMouseEnter={() => onHover(pair)}
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs font-semibold">
                        {pair.a.id} ↔ {pair.b.id}
                      </span>
                      {pair.relations.map((r) => (
                        <RelationBadge key={r} pair={pair} relation={r} />
                      ))}
                    </div>
                    {pairDetails(pair).map((d) => (
                      <p
                        key={d}
                        className="font-mono text-[11px] text-muted-foreground"
                      >
                        {d}
                      </p>
                    ))}
                  </li>
                ))}
                {pairs.length === 0 && (
                  <li className="p-3 text-xs text-muted-foreground">
                    No pairs match.
                  </li>
                )}
              </ul>
            </ScrollArea>
          </TabsContent>
          <TabsContent value="rectangles" className="min-h-0">
            <ScrollArea className="h-full">
              <ul className="divide-y">
                {analysis.summaries.map((s) => {
                  const facts = [
                    ["contains", s.contains],
                    ["inside", s.contained_by],
                    ["intersects", s.intersects],
                    ["adjacent to", s.adjacent_to],
                    ["identical to", s.identical_to],
                  ].filter(([, ids]) => ids.length > 0) as [string, string[]][]
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        className={cn(
                          "w-full px-3 py-2 text-left hover:bg-muted/60",
                          view.selected === s.id && "bg-primary/10"
                        )}
                        onClick={() =>
                          onSelect(view.selected === s.id ? null : s.id)
                        }
                      >
                        <span className="font-mono text-xs font-semibold">
                          {s.id}
                        </span>
                        <p className="text-xs text-muted-foreground">
                          {facts.length
                            ? facts
                                .map(([k, ids]) => `${k} ${ids.join(", ")}`)
                                .join("; ")
                            : "separate from all"}
                        </p>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </ScrollArea>
          </TabsContent>
        </Tabs>
      )}
    </>
  )
}
