import { ViewportPortal } from "@xyflow/react"

import { RELATIONS } from "@/lib/relations"
import { useSceneView, visiblePairs } from "@/features/analysis/scene-context"
import { useScreenPx, useStrokeWidth } from "./canvas-prefs"

/** Draws intersection points and shared (adjacent) segments in flow coordinates. */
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
      {pairs.flatMap((pair) => {
        const key = `${pair.a.id}-${pair.b.id}`
        const segments = pair.adjacency.shared.map((s, i) => {
          const { start, end } = s.segment
          const vertical = start.x === end.x
          return (
            <div
              key={`${key}-s${i}`}
              data-testid="shared-segment"
              className="rl-overlay pointer-events-none absolute"
              style={{
                left: vertical ? start.x - LINE / 2 : start.x,
                top: vertical ? start.y : start.y - LINE / 2,
                width: vertical ? LINE : end.x - start.x,
                height: vertical ? end.y - start.y : LINE,
                background: RELATIONS.adjacency.color,
                zIndex: 1000,
              }}
            />
          )
        })
        const points = pair.intersection.points.map((p, i) => (
          <div
            key={`${key}-p${i}`}
            data-testid="intersection-point"
            title={`(${p.x}, ${p.y})`}
            className="rl-overlay pointer-events-none absolute rounded-full border-background"
            style={{
              borderWidth: px(2),
              left: p.x - POINT / 2,
              top: p.y - POINT / 2,
              width: POINT,
              height: POINT,
              background: RELATIONS.intersection.color,
              zIndex: 1001,
            }}
          />
        ))
        return [...segments, ...points]
      })}
    </ViewportPortal>
  )
}
