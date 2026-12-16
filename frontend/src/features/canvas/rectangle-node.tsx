import { NodeResizer, type NodeProps } from "@xyflow/react"
import { memo, useMemo } from "react"

import { partnersOf, RELATIONS } from "@/lib/relations"
import { MIN_SIZE, type RectNode } from "@/lib/scene"
import { cn } from "@/lib/utils"
import { useSceneView } from "@/features/analysis/scene-context"
import { useScreenPx, useStrokeWidth } from "./canvas-prefs"

/** Below this on-screen size the W×H text would not fit inside the rectangle. */
const SIZE_LABEL_MIN = { width: 72, height: 36 }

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
  // Label, size and line keep their on-screen size at any zoom.
  const px = useScreenPx()
  const stroke = useStrokeWidth()
  const w = width ?? 0
  const h = height ?? 0
  const showSize =
    w >= px(SIZE_LABEL_MIN.width) && h >= px(SIZE_LABEL_MIN.height)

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
          "size-full border-foreground/70 bg-background/40 transition-opacity",
          selected && "border-primary bg-primary/10",
          dimmed && "opacity-30"
        )}
        style={{
          borderWidth: px(stroke),
          ...(color && { borderColor: color, backgroundColor: `${color}1f` }),
        }}
        aria-label={`Rectangle ${data.label}`}
      >
        <span
          className="pointer-events-none absolute font-mono leading-none font-semibold"
          style={{ fontSize: px(13), top: px(4), left: px(5) }}
        >
          {data.label}
        </span>
        {showSize && (
          <span
            className="pointer-events-none absolute font-mono leading-none text-muted-foreground"
            style={{ fontSize: px(11), bottom: px(4), right: px(5) }}
          >
            {Math.round(w)}×{Math.round(h)}
          </span>
        )}
      </div>
    </>
  )
}

export const RectangleNode = memo(RectangleNodeView)
