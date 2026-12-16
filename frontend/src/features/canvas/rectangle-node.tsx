import { NodeResizer, type NodeProps } from "@xyflow/react"
import { memo, useMemo } from "react"

import { partnersOf, RELATIONS } from "@/lib/relations"
import { MIN_SIZE, type RectNode } from "@/lib/scene"
import { cn } from "@/lib/utils"
import { useSceneView } from "@/features/analysis/scene-context"

/** A resizable rectangle. When another rectangle is selected, this one is
 * tinted with the colour of its strongest relation to it (or dimmed if none). */
function RectangleNodeView({
  data,
  selected,
  width,
  height,
}: NodeProps<RectNode>) {
  const view = useSceneView()
  const relation = useMemo(() => {
    if (!view.selected || !view.analysis || view.selected === data.label)
      return undefined
    return partnersOf(view.analysis.pairs, view.selected).get(data.label)?.[0]
  }, [view.selected, view.analysis, data.label])

  const color = relation ? RELATIONS[relation].color : undefined
  const dimmed = view.selected && view.selected !== data.label && !relation

  return (
    <>
      <NodeResizer
        isVisible={selected}
        minWidth={MIN_SIZE}
        minHeight={MIN_SIZE}
        color="var(--primary)"
      />
      <div
        className={cn(
          "size-full border-2 border-foreground/70 bg-background/40 transition-opacity",
          selected && "border-primary bg-primary/10",
          dimmed && "opacity-30"
        )}
        style={
          color
            ? { borderColor: color, backgroundColor: `${color}1f` }
            : undefined
        }
        aria-label={`Rectangle ${data.label}`}
      >
        <span className="pointer-events-none absolute top-0.5 left-1 font-mono text-[11px] font-semibold">
          {data.label}
        </span>
        <span className="pointer-events-none absolute right-1 bottom-0.5 font-mono text-[10px] text-muted-foreground">
          {Math.round(width ?? 0)}×{Math.round(height ?? 0)}
        </span>
      </div>
    </>
  )
}

export const RectangleNode = memo(RectangleNodeView)
