import {
  Background,
  BackgroundVariant,
  useViewport,
  useViewportStore,
  ViewportPortal,
} from "@xyflow/react"

import type { RectangleIn } from "@/lib/api"
import { axisSteps, ticks } from "@/lib/axis"
import { flipY } from "@/lib/scene"

/** Sizes in screen pixels; they stay the same at any zoom. */
const GAP = 18 // between the rectangle and its rulers
const PAD = 36 // how far the rulers run past the rectangle
const TICK = { minor: 4, major: 8 }
const FONT = 10
const ARROW = 6
/** Major labels this close to a highlighted value are left out so they don't overlap it. */
const CLEAR = 28

const RULER = "var(--muted-foreground)"
const MARK = "var(--primary)"

type Box = Pick<RectangleIn, "x" | "y" | "width" | "height">

const fmt = (v: number) => String(Number(v.toFixed(2)))
const isMultiple = (v: number, step: number) =>
  Math.abs(v / step - Math.round(v / step)) < 1e-6
/** Rough width of a monospace label, enough to keep two labels apart. */
const textWidth = (text: string, font: number) => text.length * font * 0.62

/**
 * X and Y rulers along the bottom and left of one rectangle, in API coordinates:
 * (x, y) is the bottom-left corner and y grows upwards. Ticks line up with 0, and
 * the rectangle's start and end on each axis are marked, with guides to its sides.
 * The SVG draws in canvas space (y down), so every API y goes through flipY.
 */
export function AxisOverlay({ rect }: { rect: Box }) {
  const { x: vx, y: vy, zoom } = useViewport()
  const paneWidth = useViewportStore((s) => s.width)
  const paneHeight = useViewportStore((s) => s.height)
  const px = (v: number) => v / zoom

  // Only the part on screen is drawn, however far the view is zoomed in. In API y,
  // the bottom of the screen is the low end.
  const view = {
    left: -vx / zoom,
    right: (paneWidth - vx) / zoom,
    low: flipY((paneHeight - vy) / zoom),
    high: flipY(-vy / zoom),
  }
  const { minor, major } = axisSteps(zoom)
  const gap = px(GAP)
  const pad = px(PAD)
  const font = px(FONT)
  const halo = {
    stroke: "var(--background)",
    strokeWidth: px(3),
    paintOrder: "stroke" as const,
  }

  const right = rect.x + rect.width
  const top = rect.y + rect.height
  // Canvas-space positions of the two rulers.
  const xLine = flipY(rect.y) + gap // the X ruler runs below the rectangle
  const yLine = rect.x - gap // the Y ruler runs left of it
  const x0 = rect.x - pad
  const x1 = right + pad
  const y0 = rect.y - pad // API y
  const y1 = top + pad // API y

  const xTicks = ticks(Math.max(x0, view.left), Math.min(x1, view.right), minor)
  const yTicks = ticks(Math.max(y0, view.low), Math.min(y1, view.high), minor)
  const nearMark = (v: number, marks: number[]) =>
    marks.some((m) => Math.abs(v - m) * zoom < CLEAR)
  // Labelled majors start at the rectangle: before it they would crowd the corner.
  const xLabels = xTicks.filter(
    (t) => t >= rect.x && isMultiple(t, major) && !nearMark(t, [rect.x, right])
  )
  const yLabels = yTicks.filter(
    (t) => t >= rect.y && isMultiple(t, major) && !nearMark(t, [rect.y, top])
  )

  const xLabelY = xLine + px(TICK.major + 3) // text hangs below the ruler
  const yLabelX = yLine - px(TICK.major + 3)
  // A narrow rectangle's end label goes one line lower (X) or further left (Y).
  const xEndY =
    rect.width * zoom < CLEAR + textWidth(fmt(right), FONT) / 2
      ? xLabelY + font * 1.2
      : xLabelY
  const yEndX =
    rect.height * zoom < FONT * 1.4
      ? yLabelX - px(textWidth(fmt(rect.y), FONT) + 6)
      : yLabelX
  const yArrow = flipY(y1) // canvas y of the Y ruler's upper end

  return (
    <ViewportPortal>
      <svg
        data-testid="axis-overlay"
        aria-hidden
        className="rl-overlay pointer-events-none absolute overflow-visible font-mono"
        style={{ left: 0, top: 0, zIndex: 999 }}
        width={1}
        height={1}
        fontSize={font}
      >
        <g stroke={RULER} strokeWidth={px(1)}>
          <line x1={x0} y1={xLine} x2={x1} y2={xLine} />
          {xTicks.map((t) => (
            <line
              key={`xt${t}`}
              x1={t}
              y1={xLine}
              x2={t}
              y2={xLine + px(isMultiple(t, major) ? TICK.major : TICK.minor)}
            />
          ))}
          <line x1={yLine} y1={flipY(y0)} x2={yLine} y2={yArrow} />
          {yTicks.map((t) => (
            <line
              key={`yt${t}`}
              x1={yLine}
              y1={flipY(t)}
              x2={yLine - px(isMultiple(t, major) ? TICK.major : TICK.minor)}
              y2={flipY(t)}
            />
          ))}
        </g>
        <g fill={RULER}>
          <polygon
            points={`${x1},${xLine} ${x1 - px(ARROW)},${xLine - px(ARROW / 2)} ${x1 - px(ARROW)},${xLine + px(ARROW / 2)}`}
          />
          <polygon
            points={`${yLine},${yArrow} ${yLine - px(ARROW / 2)},${yArrow + px(ARROW)} ${yLine + px(ARROW / 2)},${yArrow + px(ARROW)}`}
          />
          <text
            x={x1 + px(4)}
            y={xLine}
            dominantBaseline="middle"
            fontWeight={600}
          >
            x
          </text>
          <text
            x={yLine}
            y={yArrow - px(4)}
            textAnchor="middle"
            fontWeight={600}
          >
            y
          </text>
          {xLabels.map((t) => (
            <text
              key={`xl${t}`}
              x={t}
              y={xLabelY}
              textAnchor="middle"
              dominantBaseline="hanging"
              {...halo}
            >
              {fmt(t)}
            </text>
          ))}
          {yLabels.map((t) => (
            <text
              key={`yl${t}`}
              x={yLabelX}
              y={flipY(t)}
              textAnchor="end"
              dominantBaseline="middle"
              {...halo}
            >
              {fmt(t)}
            </text>
          ))}
        </g>

        {/* The rectangle's own coordinates, with guides to its sides. */}
        <g
          stroke={MARK}
          strokeWidth={px(1)}
          strokeDasharray={`${px(3)} ${px(2)}`}
        >
          {[rect.x, right].map((v, i) => (
            <line
              key={`xg${i}`}
              x1={v}
              y1={xLine + px(TICK.major)}
              x2={v}
              y2={flipY(rect.y)}
            />
          ))}
          {[rect.y, top].map((v, i) => (
            <line
              key={`yg${i}`}
              x1={yLine - px(TICK.major)}
              y1={flipY(v)}
              x2={rect.x}
              y2={flipY(v)}
            />
          ))}
        </g>
        <g fill={MARK} fontWeight={700} {...halo}>
          <text
            data-testid="axis-x-start"
            x={rect.x}
            y={xLabelY}
            textAnchor="middle"
            dominantBaseline="hanging"
          >
            {fmt(rect.x)}
          </text>
          <text
            data-testid="axis-x-end"
            x={right}
            y={xEndY}
            textAnchor="middle"
            dominantBaseline="hanging"
          >
            {fmt(right)}
          </text>
          <text
            data-testid="axis-y-start"
            x={yLabelX}
            y={flipY(rect.y)}
            textAnchor="end"
            dominantBaseline="middle"
          >
            {fmt(rect.y)}
          </text>
          <text
            data-testid="axis-y-end"
            x={yEndX}
            y={flipY(top)}
            textAnchor="end"
            dominantBaseline="middle"
          >
            {fmt(top)}
          </text>
        </g>
      </svg>
    </ViewportPortal>
  )
}

/** A small cross at (0, 0), so it is clear where the canvas coordinates start. */
export function OriginMarker() {
  const { zoom } = useViewport()
  const px = (v: number) => v / zoom
  const arm = px(6)
  return (
    <ViewportPortal>
      <svg
        data-testid="origin-marker"
        aria-hidden
        className="rl-overlay pointer-events-none absolute overflow-visible font-mono"
        style={{ left: 0, top: 0 }}
        width={1}
        height={1}
        fontSize={px(FONT)}
      >
        <g stroke={RULER} strokeWidth={px(1)}>
          <line x1={-arm} y1={0} x2={arm} y2={0} />
          <line x1={0} y1={-arm} x2={0} y2={arm} />
        </g>
        <text
          x={-px(4)}
          y={px(4)}
          textAnchor="end"
          dominantBaseline="hanging"
          fill={RULER}
          fillOpacity={0.8}
        >
          0,0
        </text>
      </svg>
    </ViewportPortal>
  )
}

/**
 * The dot grid. React Flow scales the dots with the zoom; past zoom 1 they would grow
 * into large discs, so they stay 1 px from there on.
 */
export function CanvasBackground({ gap }: { gap: number }) {
  const { zoom } = useViewport()
  return (
    <Background
      variant={BackgroundVariant.Dots}
      gap={gap}
      size={Math.min(1, 1 / zoom)}
    />
  )
}
