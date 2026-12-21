import {
  RiCursorLine,
  RiDeleteBinLine,
  RiEraserLine,
  RiFocus3Line,
  RiLoader4Line,
  RiPlayLine,
  RiRectangleLine,
  RiRulerLine,
} from "@remixicon/react"
import {
  Controls,
  MiniMap,
  Panel,
  ReactFlow,
  useReactFlow,
  useViewportStore,
  ViewportPortal,
  type OnNodesChange,
  type XYPosition,
} from "@xyflow/react"
import "@xyflow/react/dist/style.css"
import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react"

import { useTheme } from "@/components/theme-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Toggle } from "@/components/ui/toggle"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import type { RectangleIn } from "@/lib/api"
import {
  boxFromCorners,
  fromCanvasBox,
  GRID,
  makeNode,
  nextLabel,
  nodesToRectangles,
  placeBeside,
  type RectNode,
} from "@/lib/scene"
import { AnalysisOverlay } from "./analysis-overlay"
import { AxisOverlay, CanvasBackground, OriginMarker } from "./axis-overlay"
import {
  setShowAxes,
  useScreenPx,
  useShowAxes,
  useSnapStep,
} from "./canvas-prefs"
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

/** Deep enough zoom that a 10 × 10 rectangle fills a good part of the canvas. */
const MAX_ZOOM = 40

/**
 * An empty canvas opens with the origin (0, 0) this far (screen px) from its
 * bottom-left corner: y grows upwards, so the first quadrant fills the view.
 */
const ORIGIN_MARGIN = 64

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
  /** Changes when the scene was replaced from outside (the chat): the view refits. */
  fitSignal?: number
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
  const step = useSnapStep()
  const { screenToFlowPosition } = useReactFlow()
  const px = useScreenPx()
  const [start, setStart] = useState<XYPosition | null>(null)
  const [current, setCurrent] = useState<XYPosition | null>(null)
  const toFlow = (e: React.PointerEvent) =>
    screenToFlowPosition({ x: e.clientX, y: e.clientY })
  const preview = start && current ? boxFromCorners(start, current, step) : null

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
          if (preview && preview.width >= step && preview.height >= step)
            onDraw(preview)
          setStart(null)
          setCurrent(null)
        }}
      />
      {preview && (
        <ViewportPortal>
          {/* SVG so the dashed outline keeps its screen size at any zoom. */}
          <svg
            className="pointer-events-none absolute overflow-visible text-primary"
            style={{ left: 0, top: 0 }}
            width={1}
            height={1}
          >
            <rect
              x={preview.x}
              y={preview.y}
              width={preview.width}
              height={preview.height}
              fill="currentColor"
              fillOpacity={0.1}
              stroke="currentColor"
              strokeWidth={px(2)}
              strokeDasharray={`${px(6)} ${px(4)}`}
            />
          </svg>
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
  fitSignal = 0,
}: Props) {
  const { fitView, setViewport } = useReactFlow()
  const paneHeight = useViewportStore((s) => s.height)
  const placedOrigin = useRef(false)
  const snapGrid = useSnapStep()
  const [tool, setTool] = useState<Tool>("select")
  const showAxes = useShowAxes()
  // The rulers follow the last rectangle selected on its own, else the first one.
  const [axisFor, setAxisFor] = useState<string | null>(null)
  const axisNode = showAxes
    ? (nodes.find((n) => n.data.label === axisFor) ?? nodes[0])
    : undefined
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

  useEffect(() => {
    // Once the pane has a size, put the origin near the bottom-left (empty canvas only).
    if (placedOrigin.current || paneHeight === 0) return
    placedOrigin.current = true
    if (!fitOnLoad)
      void setViewport({
        x: ORIGIN_MARGIN,
        y: paneHeight - ORIGIN_MARGIN,
        zoom: 1,
      })
  }, [paneHeight, fitOnLoad, setViewport])

  useEffect(() => {
    if (!fitSignal) return
    const timer = setTimeout(() => fitView(FIT), 50)
    return () => clearTimeout(timer)
  }, [fitSignal, fitView])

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
      onSelectionChange={({ nodes: sel }) => {
        const label = sel.length === 1 ? (sel[0] as RectNode).data.label : null
        if (label) setAxisFor(label)
        onSelect(label)
      }}
      snapToGrid
      snapGrid={[snapGrid, snapGrid]}
      deleteKeyCode={["Backspace", "Delete"]}
      panOnDrag={tool === "select"}
      nodesDraggable={tool === "select"}
      forceColorMode={colorMode}
      fitView={fitOnLoad}
      fitViewOptions={FIT}
      minZoom={0.1}
      maxZoom={MAX_ZOOM}
      proOptions={{ hideAttribution: true }}
    >
      <CanvasBackground gap={GRID * 2} />
      {/* The rulers show coordinates themselves; the marker would crowd them at 0. */}
      {!axisNode && <OriginMarker />}
      <Controls showInteractive={false} />
      <MiniMap pannable zoomable className="hidden md:block" />
      <AnalysisOverlay />
      {axisNode && <AxisOverlay rect={nodesToRectangles([axisNode])[0]} />}
      {tool === "rect" && (
        <DrawLayer
          onDraw={(box) => {
            setNodes((current) => [
              ...current,
              makeNode(nextLabel(current), fromCanvasBox(box)),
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
        <Tooltip>
          <TooltipTrigger asChild>
            <Toggle
              size="sm"
              pressed={showAxes}
              onPressedChange={setShowAxes}
              aria-label="Show axes"
              className="px-0 data-[state=on]:bg-primary/15 data-[state=on]:text-primary"
            >
              <RiRulerLine />
            </Toggle>
          </TooltipTrigger>
          <TooltipContent>
            {showAxes
              ? "Hide axes"
              : "Show axes (click a rectangle to move them)"}
          </TooltipContent>
        </Tooltip>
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
