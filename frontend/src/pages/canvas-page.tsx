import { RiChat3Line, RiCpuLine, RiEyeLine } from "@remixicon/react"
import { ReactFlowProvider, useNodesState } from "@xyflow/react"
import { useEffect, useMemo, useState } from "react"

import {
  SceneViewContext,
  type SceneView,
} from "@/features/analysis/scene-context"
import { ChatPanel } from "@/features/advanced/chat-panel"
import { useLLMSettings } from "@/features/advanced/llm-settings"
import { VisionPanel } from "@/features/advanced/vision-panel"
import { AnalysisContent, SidePanel } from "@/features/analysis/results-panel"
import { useSceneAnalysis } from "@/features/analysis/use-scene-analysis"
import { SceneCanvas } from "@/features/canvas/scene-canvas"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { PairAnalysis, RectangleIn, Relation } from "@/lib/api"
import {
  loadScene,
  mergeRectangles,
  nodesToRectangles,
  saveScene,
  type RectNode,
} from "@/lib/scene"

/** Inactive advanced tabs stay mounted so the chat and the last check survive tab switches. */
const KEEP = "flex min-h-0 flex-col data-[state=inactive]:hidden"

/**
 * Larger mode tabs; the active one is filled with the primary colour.
 * Radix marks the active trigger with data-state="active" (no data-active
 * attribute), so the variants target that.
 */
const MODE_TAB = [
  "h-full gap-1.5 text-sm hover:bg-muted [&_svg:not([class*='size-'])]:size-4",
  "data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm data-[state=active]:hover:bg-primary data-[state=active]:hover:text-primary-foreground",
  "dark:data-[state=active]:border-primary dark:data-[state=active]:bg-primary dark:data-[state=active]:text-primary-foreground dark:data-[state=active]:hover:text-primary-foreground",
].join(" ")

/** Draw/generate rectangles; every pair is classified by the API. */
export function CanvasPage() {
  const [saved] = useState(loadScene)
  const [nodes, setNodes, onNodesChange] = useNodesState<RectNode>(saved)
  const [auto, setAuto] = useState(true)
  const [selected, setSelected] = useState<string | null>(null)
  const [hovered, setHovered] = useState<PairAnalysis | null>(null)
  const [filter, setFilter] = useState<Relation | null>(null)
  const { mode } = useLLMSettings()

  const rects = useMemo(() => nodesToRectangles(nodes), [nodes])
  useEffect(() => saveScene(rects), [rects])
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

  const clearHighlights = () => {
    selectByLabel(null)
    setHovered(null)
    setFilter(null)
  }

  const applyRectangles = (rectangles: RectangleIn[]) => {
    setSelected(null)
    setNodes((current) => mergeRectangles(current, rectangles))
  }

  const analysisContent = (
    <AnalysisContent
      error={scene.error}
      onFilter={setFilter}
      onHover={setHovered}
      onSelect={selectByLabel}
    />
  )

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
        <SidePanel>
          {mode === "basic" ? (
            analysisContent
          ) : (
            <Tabs defaultValue="engine" className="min-h-0 flex-1 gap-0">
              <div className="border-b p-3">
                <TabsList className="w-full group-data-horizontal/tabs:h-10">
                  <TabsTrigger value="engine" className={MODE_TAB}>
                    <RiCpuLine /> Engine
                  </TabsTrigger>
                  <TabsTrigger value="vision" className={MODE_TAB}>
                    <RiEyeLine /> Vision
                  </TabsTrigger>
                  <TabsTrigger value="chat" className={MODE_TAB}>
                    <RiChat3Line /> Chat
                  </TabsTrigger>
                </TabsList>
              </div>
              <TabsContent value="engine" className="flex min-h-0 flex-col">
                {analysisContent}
              </TabsContent>
              <TabsContent value="vision" forceMount className={KEEP}>
                <VisionPanel nodes={nodes} onBeforeCapture={clearHighlights} />
              </TabsContent>
              <TabsContent value="chat" forceMount className={KEEP}>
                <ChatPanel nodes={nodes} onApply={applyRectangles} />
              </TabsContent>
            </Tabs>
          )}
        </SidePanel>
      </div>
    </SceneViewContext.Provider>
  )
}
