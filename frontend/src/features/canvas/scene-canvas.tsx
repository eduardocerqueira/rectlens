import {
  RiCursorLine,
  RiDeleteBinLine,
  RiEraserLine,
  RiFocus3Line,
  RiLoader4Line,
  RiPlayLine,
  RiRectangleLine,
} from "@remixicon/react"
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  Panel,
  ReactFlow,
  useReactFlow,
  ViewportPortal,
  type OnNodesChange,
  type XYPosition,
} from "@xyflow/react"
import "@xyflow/react/dist/style.css"
import { useEffect, useState, type Dispatch, type SetStateAction } from "react"

import { useTheme } from "@/components/theme-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import type { RectangleIn } from "@/lib/api"
import {
  boxFromCorners,
  GRID,
  makeNode,
  MIN_SIZE,
  nextLabel,
  nodesToRectangles,
  placeBeside,
  type RectNode,
} from "@/lib/scene"
import { AnalysisOverlay } from "./analysis-overlay"
import { GenerateDialog } from "./generate-dialog"
import { RectangleNode } from "./rectangle-node"
import { StrokeWidthPicker } from "./stroke-width-picker"

/**
 * Fit view margins. React Flow 13 reads a bare number as pixels, so these are
 * percentages; the bottom one leaves room for the minimap and zoom controls.
 */
const FIT = {
  padding: { x: "10%", top: "10%", bottom: "22%" },
  duration: 300,
} as const

export type Tool = "select" | "rect"

const nodeTypes = { rect: RectangleNode }

type Props = {
  nodes: RectNode[]
  setNodes: Dispatch<SetStateAction<RectNode[]>>
  onNodesChange: OnNodesChange<RectNode>
  onSelect: (label: string | null) => void
  auto: boolean
  setAuto: (auto: boolean) => void
  analyzing: boolean
  stale: boolean
  onAnalyze: () => void
}

function useResolvedTheme(): "light" | "dark" {
  const { theme } = useTheme()
  if (theme !== "system") return theme
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light"
}

/** Drag on the canvas to draw a grid-snapped rectangle. */
function DrawLayer({
  onDraw,
}: {
  onDraw: (box: ReturnType<typeof boxFromCorners>) => void
}) {
  const { screenToFlowPosition } = useReactFlow()
  const [start, setStart] = useState<XYPosition | null>(null)
  const [current, setCurrent] = useState<XYPosition | null>(null)
  const toFlow = (e: React.PointerEvent) =>
    screenToFlowPosition({ x: e.clientX, y: e.clientY })
  const preview = start && current ? boxFromCorners(start, current) : null

  return (
    <>
      <div
        data-testid="draw-layer"
        // z-4: above the rectangles (later in the DOM than React Flow's renderer, also
        // z-4), so drawing inside one works, and below the toolbars (panels are z-5).
        className="absolute inset-0 z-4 cursor-crosshair"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          setStart(toFlow(e))
          setCurrent(toFlow(e))
        }}
        onPointerMove={(e) => start && setCurrent(toFlow(e))}
        onPointerUp={() => {
          if (
            preview &&
            preview.width >= MIN_SIZE &&
            preview.height >= MIN_SIZE
          )
            onDraw(preview)
          setStart(null)
          setCurrent(null)
        }}
      />
      {preview && (
        <ViewportPortal>
          <div
            className="pointer-events-none absolute border-2 border-dashed border-primary bg-primary/10"
            style={{
              left: preview.x,
              top: preview.y,
              width: preview.width,
              height: preview.height,
            }}
          />
        </ViewportPortal>
      )}
    </>
  )
}

function ToolButton({
  label,
  shortcut,
  children,
  ...props
}: React.ComponentProps<typeof Button> & { label: string; shortcut?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button size="icon-sm" variant="ghost" aria-label={label} {...props}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        {label}
        {shortcut && <kbd className="ml-2 font-mono">{shortcut}</kbd>}
      </TooltipContent>
    </Tooltip>
  )
}

export function SceneCanvas({
  nodes,
  setNodes,
  onNodesChange,
  onSelect,
  auto,
  setAuto,
  analyzing,
  stale,
  onAnalyze,
}: Props) {
  const { fitView } = useReactFlow()
  const [tool, setTool] = useState<Tool>("select")
  // Fit a scene that is there on load; on an empty canvas React Flow would otherwise
  // zoom to the first rectangle the user draws.
  const [fitOnLoad] = useState(() => nodes.length > 0)
  const colorMode = useResolvedTheme()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t?.closest("input, textarea, select, [contenteditable]")) return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === "v") setTool("select")
      if (e.key === "r") setTool("rect")
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  const addGenerated = (rects: RectangleIn[]) => {
    setNodes((current) => {
      // Keep the scene as it is: add beside it, relabelled so labels stay unique.
      const next = [...current]
      for (const r of placeBeside(nodesToRectangles(current), rects))
        next.push(makeNode(nextLabel(next), r))
      return next
    })
    setTimeout(() => fitView(FIT), 50)
  }

  const selectedCount = nodes.filter((n) => n.selected).length

  return (
    <ReactFlow<RectNode>
      nodes={nodes}
      onNodesChange={onNodesChange}
      nodeTypes={nodeTypes}
      onSelectionChange={({ nodes: sel }) =>
        onSelect(sel.length === 1 ? (sel[0] as RectNode).data.label : null)
      }
      snapToGrid
      snapGrid={[GRID, GRID]}
      deleteKeyCode={["Backspace", "Delete"]}
      panOnDrag={tool === "select"}
      nodesDraggable={tool === "select"}
      forceColorMode={colorMode}
      fitView={fitOnLoad}
      minZoom={0.1}
      proOptions={{ hideAttribution: true }}
    >
      <Background variant={BackgroundVariant.Dots} gap={GRID * 2} size={1} />
      <Controls showInteractive={false} />
      <MiniMap pannable zoomable className="hidden md:block" />
      <AnalysisOverlay />
      {tool === "rect" && (
        <DrawLayer
          onDraw={(box) => {
            setNodes((current) => [
              ...current,
              makeNode(nextLabel(current), box),
            ])
            // Back to select, so the new rectangle can be moved right away.
            setTool("select")
          }}
        />
      )}

      <Panel
        position="top-left"
        className="flex items-center gap-1 border bg-background/95 p-1 shadow-sm"
      >
        <ToggleGroup
          type="single"
          size="sm"
          value={tool}
          onValueChange={(v) => v && setTool(v as Tool)}
          aria-label="Tool"
        >
          <ToggleGroupItem value="select" aria-label="Select and move (V)">
            <RiCursorLine />
          </ToggleGroupItem>
          <ToggleGroupItem value="rect" aria-label="Draw rectangle (R)">
            <RiRectangleLine />
          </ToggleGroupItem>
        </ToggleGroup>
        <GenerateDialog onGenerated={addGenerated} />
        <StrokeWidthPicker />
        <ToolButton
          label="Delete selected"
          shortcut="Del"
          disabled={selectedCount === 0}
          onClick={() =>
            setNodes((current) => current.filter((n) => !n.selected))
          }
        >
          <RiDeleteBinLine />
        </ToolButton>
        <ToolButton
          label="Clear canvas"
          disabled={nodes.length === 0}
          onClick={() => setNodes([])}
        >
          <RiEraserLine />
        </ToolButton>
        <ToolButton label="Fit view" onClick={() => fitView(FIT)}>
          <RiFocus3Line />
        </ToolButton>
      </Panel>

      <Panel
        position="top-right"
        className="flex items-center gap-3 border bg-background/95 p-1 pl-3 shadow-sm"
      >
        <div className="flex items-center gap-2">
          <Switch id="auto-analyze" checked={auto} onCheckedChange={setAuto} />
          <Label htmlFor="auto-analyze" className="text-xs">
            Auto-analyze
          </Label>
        </div>
        {stale && <Badge variant="outline">outdated</Badge>}
        <Button size="sm" onClick={onAnalyze} disabled={nodes.length === 0}>
          {analyzing ? (
            <RiLoader4Line data-icon="inline-start" className="animate-spin" />
          ) : (
            <RiPlayLine data-icon="inline-start" />
          )}
          Analyze
        </Button>
      </Panel>
    </ReactFlow>
  )
}
