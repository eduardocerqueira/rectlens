import {
  RiCheckLine,
  RiCloseLine,
  RiDeleteBinLine,
  RiErrorWarningLine,
  RiInformationLine,
  RiEyeLine,
  RiLoader4Line,
} from "@remixicon/react"
import { useMutation } from "@tanstack/react-query"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { api, unwrap, type Relation, type Schemas } from "@/lib/api"
import { RELATIONS } from "@/lib/relations"
import { nodesToRectangles, type RectNode } from "@/lib/scene"
import { cn } from "@/lib/utils"
import { useVendors } from "./advanced-settings"
import { captureCanvas, nextPaint } from "./capture"
import { llmRequest, modelLabel, useLLMSettings } from "./llm-settings"
import { sameRectangles, setVisionCheck, useVisionCheck } from "./vision-result"

type Comparison = Schemas["PairComparison"]

export const MAX_VISION_RECTANGLES = 20

function Labels({
  relations,
  kind,
}: {
  relations: Relation[] | null
  kind: string | null | undefined
}) {
  if (!relations) return <Badge variant="outline">missing</Badge>
  return relations.map((r) => (
    <Badge key={r} className={RELATIONS[r].badge}>
      {RELATIONS[r].label}
      {r === "adjacency" && kind ? ` (${kind})` : ""}
    </Badge>
  ))
}

function Row({ pair }: { pair: Comparison }) {
  return (
    <li className="space-y-1 px-3 py-2">
      <div className="flex items-center gap-1.5">
        {pair.match ? (
          <RiCheckLine className="size-4 text-emerald-600" aria-label="match" />
        ) : (
          <RiCloseLine
            className="size-4 text-destructive"
            aria-label="mismatch"
          />
        )}
        <span className="font-mono text-xs font-semibold">
          {pair.a} ↔ {pair.b}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1 text-[11px]">
        <span className="w-12 text-muted-foreground">LLM</span>
        <Labels relations={pair.llm_relations} kind={pair.llm_adjacency_kind} />
      </div>
      {!pair.match && (
        <div className="flex flex-wrap items-center gap-1 text-[11px]">
          <span className="w-12 text-muted-foreground">Engine</span>
          <Labels
            relations={pair.engine_relations}
            kind={pair.engine_adjacency_kind}
          />
        </div>
      )}
      {pair.llm_reason && (
        <p className="text-[11px] text-muted-foreground">{pair.llm_reason}</p>
      )}
    </li>
  )
}

/** The LLM classifies a picture of the canvas; the engine checks every pair. */
export function VisionPanel({
  nodes,
  onBeforeCapture,
}: {
  nodes: RectNode[]
  onBeforeCapture: () => void
}) {
  const settings = useLLMSettings()
  const vendor = useVendors().data?.find((v) => v.vendor === settings.vendor)
  const saved = useVisionCheck()
  const check = useMutation({
    mutationFn: async () => {
      onBeforeCapture()
      await nextPaint()
      const rectangles = nodesToRectangles(nodes)
      const image = await captureCanvas(nodes)
      const { llm, header } = llmRequest(settings)
      const result = unwrap(
        await api.POST("/api/v1/advanced/vision", {
          params: { header },
          body: { llm, rectangles, image },
        })
      )
      return { result, rectangles }
    },
    // The last result stays until a new check succeeds or the user clears it.
    onSuccess: setVisionCheck,
  })
  const tooFew = nodes.length < 2
  const tooMany = nodes.length > MAX_VISION_RECTANGLES
  const result = saved?.result
  const changed =
    saved !== null &&
    !sameRectangles(saved.rectangles, nodesToRectangles(nodes))
  const pairs = result
    ? [...result.agreement.pairs].sort(
        (a, b) => Number(a.match) - Number(b.match)
      )
    : []

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="space-y-2 border-b p-3">
        <p className="text-xs text-muted-foreground">
          The model sees only an image of the canvas (no coordinates, no
          markers) and classifies every pair; the engine then grades it.
        </p>
        <Button
          size="sm"
          className="w-full"
          disabled={tooFew || tooMany || check.isPending}
          onClick={() => check.mutate()}
        >
          {check.isPending ? (
            <RiLoader4Line className="animate-spin" />
          ) : (
            <RiEyeLine />
          )}
          Vision check · {modelLabel(settings, vendor?.default_model)}
        </Button>
        {(tooFew || tooMany) && (
          <p className="text-xs text-muted-foreground">
            Needs 2 to {MAX_VISION_RECTANGLES} rectangles.
          </p>
        )}
        {check.error && (
          <p className="flex items-center gap-1 text-xs text-destructive">
            <RiErrorWarningLine className="size-3.5 shrink-0" />{" "}
            {check.error.message}
          </p>
        )}
      </div>
      {result && (
        <div
          className={cn(
            "flex min-h-0 flex-1 flex-col",
            check.isPending && "opacity-50"
          )}
        >
          <div className="border-b p-3">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-heading text-2xl font-semibold">
                {Math.round(result.agreement.score * 100)}%
              </span>
              <span className="text-xs text-muted-foreground">
                {result.agreement.matched}/{result.agreement.total} pairs agree
              </span>
              <Button
                variant="ghost"
                size="sm"
                className="ml-auto h-7 self-center"
                disabled={check.isPending}
                onClick={() => setVisionCheck(null)}
                aria-label="Clear vision result"
              >
                <RiDeleteBinLine /> Clear
              </Button>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className={cn(
                  "h-full",
                  result.agreement.score === 1
                    ? "bg-emerald-600"
                    : "bg-amber-500"
                )}
                style={{ width: `${result.agreement.score * 100}%` }}
              />
            </div>
            {result.llm.notes && (
              <p className="mt-2 text-xs text-muted-foreground">
                {result.llm.notes}
              </p>
            )}
            <p className="mt-2 font-mono text-[10px] text-muted-foreground">
              {result.usage.model} · {result.usage.input_tokens} in /{" "}
              {result.usage.output_tokens} out tokens
            </p>
            {changed && (
              <p className="mt-2 flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400">
                <RiInformationLine className="size-3.5 shrink-0" />
                The canvas changed since this check. Run it again to update.
              </p>
            )}
          </div>
          <ScrollArea className="min-h-0 flex-1">
            <ul className="divide-y">
              {pairs.map((p) => (
                <Row key={`${p.a}-${p.b}`} pair={p} />
              ))}
            </ul>
          </ScrollArea>
        </div>
      )}
    </div>
  )
}
