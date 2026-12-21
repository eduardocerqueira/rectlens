import { ViewportPortal } from "@xyflow/react"

import { RELATIONS } from "@/lib/relations"
import { flipY } from "@/lib/scene"
import { useSceneView, visiblePairs } from "@/features/analysis/scene-context"
import { useScreenPx, useStrokeWidth } from "./canvas-prefs"

/**
 * Draws intersection points and shared (adjacent) segments in flow coordinates.
 * SVG, not CSS boxes: browsers snap boxes to whole canvas pixels before the zoom
 * applies, so a 0.1-unit line would paint as a full unit when zoomed far in.
 */
export function AnalysisOverlay() {
  const view = useSceneView()
  const pairs = visiblePairs(view)
  // Markers keep their on-screen size at any zoom; a shared side is drawn wider
  // than the rectangle line so it shows on top of it.
  const px = useScreenPx()
  const stroke = useStrokeWidth()
  const LINE = px(stroke + 2)
  const POINT = px(9 + stroke)

  return (
    <ViewportPortal>
      <svg
        className="rl-overlay pointer-events-none absolute overflow-visible"
        style={{ left: 0, top: 0, zIndex: 1000 }}
        width={1}
        height={1}
      >
        {pairs.flatMap((pair) => {
          const key = `${pair.a.id}-${pair.b.id}`
          return pair.adjacency.shared.map((s, i) => (
            <line
              key={`${key}-s${i}`}
              data-testid="shared-segment"
              x1={s.segment.start.x}
              y1={flipY(s.segment.start.y)}
              x2={s.segment.end.x}
              y2={flipY(s.segment.end.y)}
              stroke={RELATIONS.adjacency.color}
              strokeWidth={LINE}
            />
          ))
        })}
        {pairs.flatMap((pair) =>
          pair.intersection.points.map((p, i) => (
            <circle
              key={`${pair.a.id}-${pair.b.id}-p${i}`}
              data-testid="intersection-point"
              cx={p.x}
              cy={flipY(p.y)}
              r={POINT / 2}
              fill={RELATIONS.intersection.color}
              stroke="var(--background)"
              strokeWidth={px(2)}
            >
              <title>{`(${p.x}, ${p.y})`}</title>
            </circle>
          ))
        )}
      </svg>
    </ViewportPortal>
  )
}
