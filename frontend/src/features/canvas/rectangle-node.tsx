import { NodeResizer, type NodeProps } from "@xyflow/react"
import { memo, useMemo, type CSSProperties } from "react"

import { partnersOf, RELATIONS } from "@/lib/relations"
import type { RectNode } from "@/lib/scene"
import { cn } from "@/lib/utils"
import { useSceneView } from "@/features/analysis/scene-context"
import { useScreenPx, useSnapStep, useStrokeWidth } from "./canvas-prefs"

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
  const step = useSnapStep()
  const w = width ?? 0
  const h = height ?? 0
  const showSize =
    w >= px(SIZE_LABEL_MIN.width) && h >= px(SIZE_LABEL_MIN.height)

  return (
    <>
      <NodeResizer
        isVisible={selected}
        minWidth={step}
        minHeight={step}
        color="var(--primary)"
        // Counter-scaled to a constant screen size (see .rl-resize-* in index.css).
        autoScale={false}
        handleClassName="rl-resize-handle"
        handleStyle={{ "--rl-scale": px(9 / 5) } as CSSProperties}
        lineClassName="rl-resize-line"
        lineStyle={{ "--rl-scale": px(1) } as CSSProperties}
      />
      <div
        className={cn(
          "size-full bg-background/40 transition-opacity",
          selected && "bg-primary/10",
          dimmed && "opacity-30"
        )}
        style={{
          // An inset shadow, not a border: browsers round border widths to whole
          // pixels before the zoom applies, so a thin border grows when zoomed in.
          boxShadow: `inset 0 0 0 ${px(stroke)}px ${
            color ??
            (selected
              ? "var(--primary)"
              : "color-mix(in oklab, var(--foreground) 70%, transparent)")
          }`,
          ...(color && { backgroundColor: `${color}1f` }),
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
