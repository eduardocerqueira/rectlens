import { ReactFlowProvider, useNodesState } from "@xyflow/react"
import { useMemo, useState } from "react"

import {
  SceneViewContext,
  type SceneView,
} from "@/features/analysis/scene-context"
import { ResultsPanel } from "@/features/analysis/results-panel"
import { useSceneAnalysis } from "@/features/analysis/use-scene-analysis"
import { SceneCanvas } from "@/features/canvas/scene-canvas"
import type { PairAnalysis, Relation } from "@/lib/api"
import { nodesToRectangles, type RectNode } from "@/lib/scene"

/** Draw/generate rectangles; every pair is classified by the API. */
export function CanvasPage() {
  const [nodes, setNodes, onNodesChange] = useNodesState<RectNode>([])
  const [auto, setAuto] = useState(true)
  const [selected, setSelected] = useState<string | null>(null)
  const [hovered, setHovered] = useState<PairAnalysis | null>(null)
  const [filter, setFilter] = useState<Relation | null>(null)

  const rects = useMemo(() => nodesToRectangles(nodes), [nodes])
  const scene = useSceneAnalysis(rects, auto)

  const view: SceneView = {
    analysis: scene.analysis,
    selected,
    hovered,
    filter,
  }

  const selectByLabel = (label: string | null) => {
    setSelected(label)
    setNodes((current) =>
      current.map((n) => ({ ...n, selected: n.data.label === label }))
    )
  }

  return (
    <SceneViewContext.Provider value={view}>
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <div className="relative h-[60vh] min-w-0 flex-1 md:h-auto">
          <ReactFlowProvider>
            <SceneCanvas
              nodes={nodes}
              setNodes={setNodes}
              onNodesChange={onNodesChange}
              onSelect={setSelected}
              auto={auto}
              setAuto={setAuto}
              analyzing={scene.isFetching}
              stale={scene.isStale}
              onAnalyze={scene.analyzeNow}
            />
          </ReactFlowProvider>
        </div>
        <ResultsPanel
          error={scene.error}
          onFilter={setFilter}
          onHover={setHovered}
          onSelect={selectByLabel}
        />
      </div>
    </SceneViewContext.Provider>
  )
}
