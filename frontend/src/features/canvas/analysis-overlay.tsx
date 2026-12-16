import { ViewportPortal } from "@xyflow/react"

import { RELATIONS } from "@/lib/relations"
import { useSceneView, visiblePairs } from "@/features/analysis/scene-context"

const POINT = 9
const LINE = 4

/** Draws intersection points and shared (adjacent) segments in flow coordinates. */
export function AnalysisOverlay() {
  const view = useSceneView()
  const pairs = visiblePairs(view)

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
            className="rl-overlay pointer-events-none absolute rounded-full border-2 border-background"
            style={{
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
